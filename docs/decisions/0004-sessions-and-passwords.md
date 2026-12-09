# ADR-0004 — Sessions, Password Hashing, and Rate Limits

- **Status:** Accepted (team chose server-side sessions over JWT, 2026-12-01)
- **Date:** 2026-12-01
- **Resolves:** Mini-Spec 01 §6 (session strategy, expiration, hashing, rate limits); Mini-Spec 10 §8 (session strategy per client)

## Decision

### Session strategy
- **Opaque, server-side sessions.** On login the backend generates a random token (256 bits, `crypto.randomBytes(32)`), stores **only its SHA-256 hash** in the `sessions` collection with `userId`, `createdAt`, `lastSeenAt`, `expiresAt`, and `client` (`web` | `android`), and returns the raw token once.
- **Android transport (slice 1, primary client — ADR-0011):** `Authorization: Bearer <token>`, stored only in Android Keystore-backed encrypted storage.
- **Web transport (when the web client is built):** cookie `ss_session`, `HttpOnly; Secure; SameSite=Lax; Path=/api`. Never in `localStorage`. Same `sessions` collection, same validation code.
- **Lifetime:** idle timeout 7 days (sliding; `lastSeenAt` updated at most once per hour), absolute maximum 30 days. Expired sessions are removed by a MongoDB TTL index on `expiresAt`.
- **Logout** deletes the session document. "Sign out of all devices" = delete all of the user's sessions (endpoint deferred; trivial to add).
- **CSRF (web only, implemented with the web client):** `SameSite=Lax` plus a double-submit token. The backend sets a readable `ss_csrf` cookie, and the web client sends its value in the `X-CSRF-Token` header on every non-GET request. Requests authenticated with a bearer token skip the CSRF check.

### Passwords
- **Argon2id** (`argon2` npm package) with library defaults or stronger (memory at least 19 MiB, iterations at least 2, parallelism 1).
- Password rules: minimum 10 characters, maximum 128; no composition rules; reject passwords on a common-passwords list.
- Email is normalized (trim + lowercase) before storage and lookup; unique index on the normalized email.
- Login failure returns the same error code (`AUTH_INVALID_CREDENTIALS`) whether or not the email exists, with similar response timing.

### Rate limits (slice 1)
- `POST /auth/login`: 5 attempts per minute per (IP + normalized email), and 20 per minute per IP.
- `POST /auth/register`: 5 per hour per IP.
- Exceeding a limit returns HTTP 429 with code `RATE_LIMITED`.

## Consequences
- Revocation is immediate (delete the document), which is the main reason for not choosing JWTs.
- One extra indexed DB lookup per request; acceptable at our scale.

## Alternatives considered
- JWT access + refresh tokens — stateless, but revocation and refresh rotation add complexity with no benefit at our scale.
- bcrypt — acceptable, but Argon2id is OWASP's first recommendation.
