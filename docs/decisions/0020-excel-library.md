# ADR-0020 — Excel Library: SheetJS Community Edition from the Official CDN, Committed Fixture Generator

- **Status:** Proposed
- **Date:** 2026-12-11
- **Resolves:** ADR-0007 §Parsing "Excel library" (requirements only, no library named); ADR-0005 §Backend "Excel parsing library for imports: see ADR-0007"; how S1-02 produces the binary `.xlsx` fixtures (ADR-0003, ADR-0014). Refines ADR-0007.

## Context
S1-02 must commit binary `.xlsx` fixtures in `server/test/fixtures/isracard/` (ADR-0014) that reproduce the verified layout (`TEMPLATE.md`), and S1-10 must parse the same format in the server. No Excel library is installed (root `package.json` and `server/package.json` have none). ADR-0007 sets the requirements only:
- supports the verified format — `.xlsx` (TEMPLATE.md §1); `.xls` only if needed;
- reads **cell values only** — no formula evaluation, no macros, no external links;
- if SheetJS is used, it is installed from its official distribution, not the outdated `xlsx` package on the npm registry.

The fixtures need more than "any spreadsheet": a Hebrew worksheet name, text cells that look like dates (`DD.MM.YY`) and digit-only voucher text, numeric amount cells with format `#,##0.00`, a **plain-text amount cell** next to numeric ones (ADR-0018 §6, Q12 b), multi-line text cells (`תשלום 3 מתוך 3` + newline + `תשלום אחרון`), Unicode direction marks, `""` cells, and merged ranges (TEMPLATE.md §1–§4). The parser must tell a text cell from a number cell (ADR-0018 §6) and must read the stored number, not a formatted string.

Owner decision (Faigy, 2026-12-11, verbatim, option chosen in chat): "cto ADR, then library (Recommended)" — option text: "The cto proposes an ADR choosing one Excel library (meeting ADR-0007), used by S1-02 for a committed fixture-generator script and later by the S1-10 parser. S1-02 adds it as a pinned dependency and changes package-lock.json. Costs one more ADR approval by both partners before the dev starts."

### Options checked (registry data read on 2026-12-11 with `npm view` and the SheetJS CDN; nothing installed)

| Option | Version / source | Licence | Last release | Runtime deps | Read `.xlsx` | Write `.xlsx` | `.xls` | Cell type visible (text vs number) |
|---|---|---|---|---|---|---|---|---|
| **A. SheetJS CE** | `0.20.3`, `https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz` (official) | Apache-2.0 | 0.20.3 is the current CDN `xlsx-latest` | **none** (bundled; TypeScript types included) | yes | yes (merges, number formats `z`, text cells) | yes | yes (`cell.t` = `s` / `n` / …, raw `cell.v`) |
| B. ExcelJS | `exceljs@4.4.0` (npm) | MIT | 2023-10-19 (4.3.0 was 2021-08) | 9 (`archiver`, `unzipper`, `jszip`, `saxes`, `tmp`, `uuid@^8`, `fast-csv`, `dayjs`, `readable-stream`) and their trees | yes | yes (rich styling) | no | yes |
| C. `read-excel-file` + `write-excel-file` | `9.3.25` + `4.1.12` (npm) | MIT | both 2026-12 | 4 + 2 (`fflate`, `saxen`, `unzipper-esm`, `worker-f`; `archiver-node`) | yes | yes | no | partly (reader maps to JS values; built for schema-based reading) |
| (rejected) `xlsx` on npm | `0.18.5` | Apache-2.0 | 2022 | — | — | — | — | — |

The npm `xlsx@0.18.5` is excluded by ADR-0007: it is no longer updated on the registry and has known advisories fixed only in later CDN releases (prototype pollution, fixed in 0.19.3; ReDoS, fixed in 0.20.2).

## Decision

### 1. Library: SheetJS Community Edition 0.20.3 — one library for writing fixtures and reading imports
- The server uses **SheetJS CE `0.20.3`**, installed from the official SheetJS CDN tarball **`https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz`**, never from the npm registry `xlsx` package and never from a third-party republish (e.g. `@e965/xlsx`).
- Exact pin: the `package.json` value is the versioned tarball URL above (not `xlsx-latest`, no range). `package-lock.json` records that URL as `resolved` and its `integrity`. The integrity measured by the cto on 2026-12-11 is `sha512-oLDq3jw7AcLqKWH2AhCpVTZl8mf6X2YReP+Neh0SJUzV/BdZYjth94tG5toiMB1PPrYtxOCfaoUCkvtuH+3AJA==`; the S1-02 reviewer checks that the lockfile entry has this exact value.
- The package name in `node_modules` is `xlsx`; code imports it as an ES module (`import * as XLSX from 'xlsx'`) and works on buffers (`XLSX.read(buffer, …)`, `XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' })`), not on SheetJS file helpers.
- The same library is used by the S1-02 fixture generator and the S1-10 parser. No second Excel library is added in slice 1.

### 2. How it meets ADR-0007 (rules for S1-10)
- **Cell values only.** The parser calls `XLSX.read` with `cellFormula: false`, `cellHTML: false`, `cellStyles: false`, `cellDates: false`, `bookVBA: false` and `sheetStubs: false`, and uses only each cell's type `t` and raw value `v`. It never uses the formatted text `w`, never calls `sheet_to_json` with date or text conversion, and never runs any calculation. SheetJS does not evaluate formulas (a formula cell yields only its stored result), does not run macros, and does not fetch external links.
- **Format gate before the library.** SheetJS can read many formats (CSV, HTML, ODS, SpreadsheetML, …). The parser calls it **only after** the magic-byte check of ADR-0007 has accepted the file as `.xlsx` (ZIP); `.xls` (OLE2) is not accepted in slice 1, because TEMPLATE.md §1 verified `.xlsx` only. A later ADR may enable `.xls` without changing the library. The `.xlsm` rejection stays as ADR-0007 and Spec 02 define it; this ADR does not change how it is detected.
- **Text vs number.** Amount cells with `t = 'n'` are converted by ADR-0018 §6; a C/E cell with `t = 's'` follows the plain-decimal-text rule of ADR-0018 §6 (Q12 b). Columns A (date text) and G (voucher text) are read as text and never converted to numbers or Excel dates.
- **Errors.** Any exception thrown by `XLSX.read`, or a workbook without the expected worksheet, is mapped to `IMPORT_FILE_UNREADABLE` (ADR-0012); the library message is not returned to the client and not logged with file content (ADR-0005 redaction).

### 3. Where the dependency lives
- In **`server/package.json` → `dependencies`** (not `devDependencies`, not the root `package.json`): the S1-10 parser needs it at run time, and the fixture generator is part of the same workspace.
- S1-02 is the card that adds it, so S1-02 changes `server/package.json` and `package-lock.json` (Project Config > Git: only a card that adds a dependency changes the lockfile) and calls this out in its PR description (shared files rule).

### 4. Fixture generator (S1-02)
- **Location:** `server/test/fixtures/isracard/generate.ts` — TypeScript, because `server/` is application code (ADR-0015 §Scope); it is covered by `npm run typecheck` and `npm run lint` (`server/tsconfig.json` includes `test/`).
- **Committed and re-runnable:** the script and every file it writes (`<scenario>.xlsx`, and any non-Excel fixture it produces, such as the corrupted file) are committed. Running it again rewrites the same fixtures. It is run by a server script **`npm run fixtures:isracard -w server`**; S1-02 chooses the invocation, **without adding any other dependency** (e.g. no `tsx`), and it must work on the Node versions allowed by `engines`.
- **Source of truth:** the generator is the source of truth for every Excel fixture. A fixture is changed only by changing the script and re-running it; hand-edited `.xlsx` files are not accepted. `<scenario>.expected.json` files are written by hand from the spec and ADRs (ADR-0003), **not** by the generator and not by the parser, so they stay an independent check.
- **Synthetic data only (ADR-0003):** every value in the script is invented, following TEMPLATE.md's layout and invented examples (card digits `0000`-style placeholders, invented names, merchants and voucher numbers). The script never reads an input file; it builds each workbook from literals in the code. File names follow ADR-0014 (lowercase kebab-case scenario names), never the Isracard export name pattern.
- **Reviewer check (binaries match the script):** a Vitest test `server/test/fixtures/isracard/fixtures.test.ts` regenerates every fixture in memory and compares it with the committed file — for Excel files cell by cell (worksheet names, used range, every cell's type `t` and raw value `v`, number format of amount cells, merged ranges); for non-Excel fixtures byte for byte. Byte-identical `.xlsx` output is **not** required (ZIP timestamps and document properties may differ). The test runs in `npm test` and in CI, so a stale or hand-edited fixture fails the build. The reviewer also re-runs `npm run fixtures:isracard -w server` and checks the cell comparison passes and `git status` shows no unexpected file.

## Consequences
- S1-02 may change `server/package.json` (one `dependencies` entry and the `fixtures:isracard` script) and `package-lock.json`, and adds a one-line note on the S1-02 row in `docs/plan/slice-1-backlog.md` that it adds SheetJS per ADR-0020. S1-10 uses the same library with the read options in §2 and adds no Excel dependency.
- **No automatic update alerts:** a package installed from a tarball URL is not tracked by npm's registry advisories the way registry packages are, so `npm audit` and Dependabot do not report new SheetJS issues. A version change is a deliberate change: a new ADR or an amendment of this one, with the new versioned URL and integrity.
- **Availability:** a fresh `npm ci` depends on `cdn.sheetjs.com` being reachable (npm's cache serves repeat installs). If the CDN is unreachable in CI, the install fails loudly instead of falling back to the registry package.
- One library covers both writing and reading, so the fixtures are produced with the same cell model the parser reads; to keep the check independent, the expected results stay hand-written (§4).
- `.xls` support stays available in the same library if a later export needs it (ADR-0007 "if needed"), without a new dependency.
- Licence: Apache-2.0 requires keeping the licence and notice when the library is distributed; the server is not distributed in slice 1, so nothing extra is needed now.

## Alternatives considered
- **ExcelJS 4.4.0 (npm)** — mature, MIT, rich writer; but no release since 2023-10, nine runtime dependencies with deep trees (archiver, unzipper, tmp, uuid 8) that increase the audit surface for a parser of untrusted uploads, and no `.xls` reader if ADR-0007's "if needed" ever applies.
- **`read-excel-file` + `write-excel-file` (npm)** — small, MIT, actively maintained, on the registry (so `npm audit` covers them); but two libraries instead of one, `.xlsx` only, and the reader is designed for schema-based conversion, so S1-10 would have to make sure it never converts the date-like text in column A or the voucher text in column G. A reasonable second choice if the owners prefer registry packages over a CDN tarball.
- **`xlsx@0.18.5` from the npm registry** — forbidden by ADR-0007; outdated, with known advisories fixed only in CDN releases.
- **Third-party republishes of SheetJS on npm (e.g. `@e965/xlsx@0.20.3`)** — same code but not the official distribution required by ADR-0007, and a trust dependency on an unrelated publisher.
- **Commit hand-made `.xlsx` files without a generator** — no way for a reviewer to see what a binary contains or to repeat it; the owner chose a committed generator.
- **Two libraries (a writer for fixtures as a devDependency, another reader at run time)** — more dependencies, and the fixtures would be written with a different cell model than the one the parser reads; no benefit for slice 1.

## Decisions for the owners
1. Library: **A — SheetJS CE 0.20.3 from `https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz`** (recommended), B — ExcelJS 4.4.0, or C — `read-excel-file` 9.3.25 + `write-excel-file` 4.1.12.
2. Accept that a CDN-installed dependency is not covered by `npm audit` / Dependabot, and that version changes go through an ADR (Consequences).
3. Accept the fixture check by cell comparison (not byte identity) for `.xlsx` files (§4).
