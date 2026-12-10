# ADR-0005 — Tech Stack, Repository Layout, and Testing

- **Status:** Accepted (team chose TypeScript everywhere and Fastify, 2026-12-01)
- **Date:** 2026-12-01
- **Resolves:** Mini-Spec 10 §8 (web libraries, hosting/domain, contract-to-model generation, mobile browsers); Mini-Spec 04 §6 (web charting library)

## Decision

### Repository
Monorepo with npm workspaces, following Mini-Spec 10 §6:

```
/api                 openapi.yaml — the contract (source of truth)
/server              Node.js backend (workspace)
/android             Kotlin Android app — primary client, slice 1 (Gradle project, ADR-0011)
/web                 React web client (workspace) — secondary, later slice
/docs                specs and decisions
docker-compose.yml   local MongoDB
```

### Backend
- Node.js 22 LTS, **TypeScript**, **Fastify**. TypeScript is used everywhere: server and web client (React with TypeScript). No plain-JavaScript source files.
  *Clarified by ADR-0015: "TypeScript everywhere" covers application code only; tooling (`.claude/hooks/`, `tools/`, tool config files) is exempt.*
- Excel parsing library for imports: see ADR-0007.
- Request and response validation with JSON Schemas derived from `api/openapi.yaml`.
- MongoDB through the official `mongodb` driver with a thin repository layer (one module per collection). Every query on user-owned data takes `userId` as a required parameter.
- Structured logging with `pino`; a redaction list removes `password`, tokens, cookies, `description`, and raw file content.

### Android
See ADR-0011 (primary client: Kotlin, Compose, Retrofit, Hilt, Vico, min SDK 26).

### Web (secondary — applies when the web client is built)
- **Vite + React + TypeScript**, React Router, **TanStack Query** for server state, **Recharts** for charts, `react-i18next` (ADR-0002).
- UI components: a small in-house set styled with CSS modules and logical properties; no heavy UI kit in slice 1.
- API types generated with **`openapi-typescript`**; CI fails if the generated types are stale.
- Target: desktop browsers. Layout must not break at mobile widths but is not optimized for them.

### Deployment topology
- Web and API are served from **the same origin** (`/` and `/api/v1`). In development, Vite proxies `/api` to the backend. This avoids CORS for the web client and simplifies cookies.
- Production hosting is deferred (not needed for slice 1).

### Testing
- **Vitest** for unit tests (server and web).
- **Supertest + mongodb-memory-server** for API integration tests.
- React Testing Library for web components.
- Every acceptance criterion in a task maps to at least one automated test.
- CI (GitHub Actions) on every PR: lint, type-check, tests, contract check.

## Alternatives considered
- Express — more familiar, but schema validation and typing are built into Fastify.
- Separate repositories — harder to keep the contract, server, and clients in sync.
- Next.js — a server-rendered framework is not needed; the backend is a separate shared API.
