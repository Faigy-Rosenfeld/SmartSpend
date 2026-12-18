# ADR-0026 — Import Upload Size Limit: 5 MB on POST /api/v1/imports Only

- **Status:** Proposed
- **Date:** 2026-12-18
- **Resolves:** ADR-0025 §"Not decided here" (questions 1 to 3) for the upload route; spec 02 AC-02.11 (5 MB). **Refines** ADR-0007 (5 MB limit), ADR-0012 (413 `IMPORT_FILE_TOO_LARGE`) and ADR-0024 §3 (1 MiB `bodyLimit`), without changing them.

## Context
Owner decision (2026-12-18, Faigy approved via Odelia, relayed by ceo, verbatim): "5 MB Excel size limit on the import route only (per spec 02), with a short ADR from the cto."

ADR-0007 and spec 02 (AC-02.11) set a 5 MB file limit with 413 `IMPORT_FILE_TOO_LARGE`; ADR-0012 and the contract (`uploadImport`, response `413`) already define that code. The server limits every body to 1 MiB (Fastify default `bodyLimit` 1,048,576 bytes in the installed `fastify` 5.12.9; ADR-0024 §3) and answers 400 `VALIDATION_FAILED` with `Connection: close` (ADR-0025), so an Excel file over 1 MiB cannot be uploaded today. ADR-0025 left three questions to this ADR: drain versus reverse proxy, 400 versus 413, and how the AC-02.11 test proves that the client receives the error. `server/package.json` has no multipart parser; Fastify core has none, so S1-11 adds one.

## Decision
1. **Value.** 5 MB means **5,000,000 bytes** (decimal MB, not MiB). A file of exactly 5,000,000 bytes is accepted; 5,000,001 bytes is rejected. The limit counts the bytes of the `file` part, not the whole multipart request.
2. **Route.** Only `POST /api/v1/imports` (`uploadImport`). Every other route keeps the global 1 MiB `bodyLimit` and the ADR-0025 behavior (400 `VALIDATION_FAILED`). The global limit is not raised.
3. **Whole-request cap.** The upload route accepts a request of at most 5,000,000 + 65,536 bytes (file plus multipart framing and the `sourceId` field). A request whose `Content-Length` is over that cap, or whose streamed body passes it, is too large.
4. **Error.** On this route, a file part over 5,000,000 bytes or a request over the cap in item 3 returns **413 `IMPORT_FILE_TOO_LARGE`** in the ADR-0012 envelope (`details: []`), with `Connection: close`. No import record is created (ADR-0013). Malformed multipart framing stays 400 `VALIDATION_FAILED`.
5. **Delivery: option (b), drain with a cap.** After the limit is passed, the server stops buffering and reads and discards the rest of the body, up to 10,000,000 bytes in total or 10 seconds, whichever comes first, then sends the 413 and closes. Past the cap it sends the 413 and closes at once; delivery is then best effort, as in ADR-0025. Option (c), a reverse proxy, waits for the hosting decision (ADR-0005).
6. **Parser.** The multipart parser S1-11 adds must enforce a per-file byte limit while streaming (no full buffering past the limit) and let the handler map the limit to `IMPORT_FILE_TOO_LARGE`. The package and its version are verified against the installed version in S1-11 and named in its PR, since it changes `server/package.json`.
7. **Tests (AC-02.11).** Over a real socket: (a) a full body with a 5,000,001-byte file gets the 413 envelope, not a reset (proves item 5); (b) headers with a `Content-Length` over the cap and only a few body bytes get the 413 envelope; (c) a 5,000,000-byte file is not rejected for size. Fixtures are synthetic (ADR-0003).
8. **Clients.** Android checks the size before uploading and treats a reset during upload as a network error (ADR-0025 §Android); S1-19 checks how OkHttp reports a server error after a failed body write.

## Not decided here
- **Decompressed size (zip bomb).** An `.xlsx` is a zip archive. ADR-0007, ADR-0018 and ADR-0020 set no limit on the decompressed size or on parser memory; the 10,000-row limit is checked only after parsing. This ADR limits only the uploaded bytes.

## Consequences
- Isracard exports up to 5 MB can be uploaded; other routes are unchanged.
- The drain costs the server up to 10 MB of discarded reads per oversized upload. The 20-uploads-per-hour limit and authentication bound that cost.
- S1-11 adds a multipart dependency and a route-level size configuration.

## Alternatives considered
- 5 MiB (5,242,880 bytes): the user sees "5 MB" and Android shows decimal units, so 5,000,000 bytes is the less surprising limit.
- Raise the global `bodyLimit` to 5 MB: widens every JSON route; rejected (owner: import route only).
- 400 `VALIDATION_FAILED` for an oversized upload: contradicts AC-02.11 and ADR-0012; rejected.
- Option (a) from ADR-0025 (reply, then close at once): a 5 MB upload often loses the reply on Windows clients; rejected for this route.
- Option (c) reverse proxy only: depends on hosting, and the tests could not cover it; deferred.
