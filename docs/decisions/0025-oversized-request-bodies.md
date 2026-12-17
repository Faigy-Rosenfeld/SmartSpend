# ADR-0025 — Oversized Request Bodies: 400 Envelope, Then Close

- **Status:** Accepted
- **Accepted-by:** owners (both partners), 2026-12-17, relayed by ceo: Odelia: "Choose (a) for the oversized body, pending Faigy's agreement on the ADR."; Faigy: "Accept ADR-0025 (option a)."
- **Edited:** 2026-12-17, editorial only (two sentences left from the Proposed draft; no decision changed), owner decision relayed by ceo: Odelia: "Approve (a): one docs commit on s1-08-auth, before the PR branches are built. Show the before and after of the two sentences in the card comment so Faigy can see it's editorial; no separate OK needed."
- **Date:** 2026-12-17
- **Resolves:** S1-08 cto diagnosis, cause B (the S1-07 test "maps a body over 1 MiB to 400 VALIDATION_FAILED" fails with `ECONNRESET` in some runs). **Refines** ADR-0012 §Error envelope and ADR-0024 §3 (Fastify `bodyLimit` of 1 MiB).

## Context
Owner decision in chat (Odelia, 2026-12-17, verbatim, relayed by ceo): "Choose (a) for the oversized body, pending Faigy's agreement on the ADR. In the ADR, record that full-body oversized uploads are untested and must be decided in the import ADR (together with (b) vs (c) and 400 vs 413)." This ADR records option (a). Both partners accepted it on 2026-12-17 (see Accepted-by).

The server limits every request body to 1 MiB (Fastify `bodyLimit`, ADR-0024 §3). A larger body raises `FST_ERR_CTP_BODY_TOO_LARGE`, which `server/src/errors.ts` (S1-07) maps to 400 `VALIDATION_FAILED` with `details: []`. The S1-07 test sends the whole oversized body before it reads the reply. In some runs that test gets `ECONNRESET` instead of the envelope.

Evidence (cto diagnosis on the S1-08 card, 2026-12-17; logs in the cto session scratchpad on Odelia's machine, not in the repository):
- **Server side, same on Windows and Linux.** The server socket was logged on unmodified code. In 400 of 400 connections on Windows and 400 of 400 on Linux (Docker, Node 26), the order was the same. The full 230-byte 400 response is written with `Connection: close`, then `socket.end()` runs, then Node calls `socket.destroy()` 0.1 to 3 ms later while request bytes are still unread. The kernel then sends a TCP reset. (`cto2/b2-windows.txt`, `cto2/b2-linux.txt`)
- **Client side, depends on the operating system and the HTTP library:**
  - Windows discards received but unread data when the reset arrives. A client that writes the whole body before reading lost the response in 32 of 100 tries (1 MiB + 1) and 45 of 100 tries (2 MiB). A client that reads while it writes lost it in 4 of 100 and 11 of 100 tries. (`cto2/b2-windows.txt`)
  - Linux keeps the data. A client that reads after the write error got the envelope in 260 of 260 tries. (`cto2/b-linux-python-rerun.txt`)
  - A Node client on Linux destroys its socket on `EPIPE` and lost the response in 12 to 31 % of tries. (`cto2/b2-linux.txt`)
- **Headers first.** A client that sends headers with `Content-Length` over 1 MiB and only 2 body bytes, then reads, got "400 envelope + `Connection: close`" in 500 of 500 tries. This is the same Fastify branch as a full oversized body. (`cto2/b3-headers-first.txt`)
- Draining the body before closing (option b) gave 100 % delivery on both operating systems in the same experiments.

No legitimate slice-1 JSON request comes near 1 MiB, so users are not affected today. The Isracard upload (spec 02, AC-02.11: over 5 MB → 413 `IMPORT_FILE_TOO_LARGE`) can hit the same race; see "Not decided here".

## Decision

### 1. Server behavior for a body over the limit (option a)
- For a request body over the server limit (1 MiB, Fastify `bodyLimit`), the server writes the ADR-0012 error envelope, 400 `VALIDATION_FAILED` with `details: []`, with the header `Connection: close`, and then closes the connection. No change to `server/src/errors.ts` or to Fastify's body handling.
- Request bytes are still unread when the server closes, so the operating system can send a TCP reset. A client may then see a connection reset instead of the envelope. The server guarantees that it **writes** the envelope before it closes. It does not guarantee that every client **receives** it.
- Clients check sizes before sending. A client never sends a body it knows is over the server limit, and it treats a connection reset during an upload as a generic network error.

### 2. Test of the server guarantee
- The S1-07 test in `server/test/errors.test.ts` ("maps a body over 1 MiB to 400 VALIDATION_FAILED with no details") asserts what the server guarantees, deterministically, over a real socket. It sends request headers with a `Content-Length` over 1 MiB, then reads the reply and checks the 400 `VALIDATION_FAILED` envelope and `Connection: close` (500 of 500 in `cto2/b3-headers-first.txt`).
- The test no longer sends the whole oversized body. No retry, no longer timeout and no skipped assertion is added to make the old test pass.
- The S1-08 backend-dev makes this test change and updates the ADR references in `server/test` (ADR-0023 → ADR-0024, plus this ADR).

## Not decided here: full-body oversized uploads (decided in the import ADR for S1-11)
As the owner asked, this is recorded explicitly:
- **Full-body oversized uploads are untested.** No test sends a whole body over the limit and expects the envelope. Whether a client receives the error in that case is not guaranteed by this ADR.
- The import ADR for S1-11 (upload endpoint, spec 02) must decide:
  1. **(b) versus (c):** (b) on a body over the limit, read and discard the rest of the body up to a cap (bytes and time), then reply and close, so that delivery is reliable; or (c) enforce the size limits at a reverse proxy (depends on the open hosting decision, ADR-0005).
  2. **400 `VALIDATION_FAILED` versus 413 `IMPORT_FILE_TOO_LARGE`** for an oversized upload: spec 02 AC-02.11 and ADR-0012 §Error codes require 413 `IMPORT_FILE_TOO_LARGE` for a file over 5 MB, while the general 1 MiB `bodyLimit` answers 400 `VALIDATION_FAILED`. The import ADR fixes the upload route's limit and which code applies to which size.
  3. How the test for AC-02.11 shows that the client receives the error, not a reset.

## Android
Whether OkHttp, which writes the whole body before reading, shows the server's error rather than a reset after a failed body write was not verified. S1-19 (import flow) checks it; a note is on that card. Until then, the Android client checks the file size before uploading (spec 02, 5 MB).

## Consequences
- S1-07's oversized-body test becomes deterministic and stays a real-socket test; the S1-08 suite no longer depends on this race.
- No app code changes in S1-08 for this cause.
- Clients must validate sizes locally and handle a connection reset as a network error; a server-side size message can be lost.
- The import ADR for S1-11 inherits the open questions above and cannot rely on this ADR for upload delivery.
- Refines ADR-0012 (the envelope for an oversized body is written but its delivery is best-effort) and ADR-0024 §3 (`bodyLimit` behavior), without changing either.

## Alternatives considered
- (b) Drain the body up to a cap, then close — 100 % delivery in the experiments, but an app change in the S1-07 area, the server reads unwanted bytes up to the cap, and the client must finish its upload before it sees the error. Left to the import ADR, where users can hit it.
- (c) Enforce limits at a reverse proxy — depends on the hosting decision and does not fix the test. Left to the import ADR.
- Keep the old test and retry or skip on `ECONNRESET` — hides the behavior instead of stating it; rejected.
