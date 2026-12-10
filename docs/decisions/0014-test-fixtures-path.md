# ADR-0014 — Test Fixtures Path for Isracard Excel Fixtures

- **Status:** Accepted
- **Accepted-by:** owners (both partners), 2026-12-10, relayed by ceo: "- Accept ADR-0012, ADR-0013, ADR-0014, ADR-0015 and ADR-0016 with the 41 values as written, except these changes: 15. Fix the three wording issues: yes."
- **Date:** 2026-12-10
- **Resolves:** Contradiction between ADR-0003 (fixtures in `server/test/fixtures/csv/`) and ADR-0007 (Isracard Excel import); location of `TEMPLATE.md` before `server/` exists (S1-01); ADR-0006 §Currency "user maps" wording vs ADR-0007 (no mapping screen). Amends ADR-0003, ADR-0006 and ADR-0007.

## Context
ADR-0003 puts test fixtures in `server/test/fixtures/csv/`, but ADR-0007 made the slice-1 import format the Isracard **Excel** export, so the fixtures are `.xlsx` or `.xls` files, not CSV. `.gitignore` already allows `**/test/fixtures/**/*.xlsx` and `*.xls`. ADR-0007 puts `TEMPLATE.md` in `server/src/import/templates/isracard/`, but S1-01 (template verification) does not depend on S1-03, which creates `server/`. ADR-0006 §Currency says "the user maps the charged ILS amount", while ADR-0007 has no mapping screen in slice 1.

Owner decisions (verbatim, 2026-12-10, both partners):
- Q15: "Accept cto: a small ADR that replaces the fixtures path (Excel, per ADR-0007) and fixes ADR-0006 wording."
- Q21: "S1-01 may create the fixtures folder defined by the ADR from answer 15, and TEMPLATE.md goes there."

## Decision

### Fixtures path (amends ADR-0003)
- Isracard fixtures live in **`server/test/fixtures/isracard/`**. This replaces `server/test/fixtures/csv/` in ADR-0003. All other ADR-0003 rules stay: synthetic values only, layout copied by hand, never a real export.
- Each fixture is an Excel file in the format verified by S1-01 (`.xlsx` or `.xls`) with a companion **`<name>.expected.json`** holding the expected parsed result (ADR-0003).
- File names are lowercase kebab-case scenario names, e.g. `normal-month.xlsx` + `normal-month.expected.json`. The scenarios are the ones listed in ADR-0007 §Consequences.
- Fixtures for later formats (other card companies, CSV) get their own sibling folder, e.g. `server/test/fixtures/<provider>/`.

### TEMPLATE.md location (amends ADR-0007, Q21)
- `TEMPLATE.md` (the verified Isracard layout, ADR-0007 §"Template must be verified first") lives in **`server/test/fixtures/isracard/TEMPLATE.md`**, next to the fixtures that reproduce it, instead of `server/src/import/templates/isracard/TEMPLATE.md`.
- **S1-01 creates the folder `server/test/fixtures/isracard/`** and adds only `TEMPLATE.md`. It does not create `server/package.json` or any other part of the server workspace; S1-03 creates the workspace around the existing folder and must keep it.
- The adapter code stays in `server/src/import/templates/isracard/` (ADR-0007); it links to `TEMPLATE.md` in a comment instead of holding a copy.

### Currency wording (amends ADR-0006 §Currency)
- ADR-0006 "the user maps the **charged ILS amount**" reads: **the import adapter uses the charged ILS amount** (ADR-0007 §Parsing). There is no user column mapping in slice 1. The rest of ADR-0006 §Currency is unchanged.

## Consequences
- S1-01 can be done before S1-03, and S1-02 (fixtures) has a fixed path.
- The `.gitignore` exceptions already allow Excel files under `**/test/fixtures/**`; no change is needed. The rule "no real data" still depends on review, because `.gitignore` cannot tell a synthetic file from a real one.
- ADR-0003, ADR-0006 and ADR-0007 keep their text. Each carries a one-line "Amended by ADR-0014" note at the changed line (ADR-0007 at the `TEMPLATE.md` path, approved by the owners on 2026-12-10). The amendments are in effect since this ADR was Accepted.
- When test runners scan `server/test/`, `TEMPLATE.md` and `*.expected.json` must not be picked up as tests (Vitest matches `*.test.ts` only by default).

## Alternatives considered
- Keep `TEMPLATE.md` in `server/src/import/templates/isracard/` and let S1-01 create that folder — puts documentation in source code before any code exists, and splits it from the fixtures that copy its layout.
- Put `TEMPLATE.md` in `docs/` — outside `server/`, so S1-01 would not touch `server/` at all; rejected by the owners (Q21 places it in the fixtures folder).
- Rename to `server/test/fixtures/excel/` — names the file type, not the source; a second Excel provider would share the folder.
