import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { validateReport } from "./report-guard.mjs";

const HOOK_PATH = fileURLToPath(new URL("./report-guard.mjs", import.meta.url));
const FENCE = "```";
const DEV_DONE_ID = "6b15728d9c73d1e1372cd1ad";
const HUMAN_DEV_CHECK = "Dev REPORT check: n/a (human card)";
const DOCS_ONLY_BUILD = "Build: not configured (docs-only card)";
const DEV_CHECK_ERROR = 'missing "Dev REPORT check: ok (<dev DONE comment id>)" or "Dev REPORT check: n/a (human card)"';

const DEV_DONE_ROUND_1 = `DONE
REPORT SBX-007 | backend-dev | DONE
Branch: card/SBX-007-notes-routes-plugin @ 6edbe09
Summary: extractText and GET/POST /notes moved into backend/src/notes-routes.ts (Fastify plugin, option: clock). buildApp keeps isReady/clock and the health route, and registers the plugin under /api/v1.
Changes: backend/src/notes-routes.ts (new), backend/src/app.ts. No test, contract or lockfile changes.
Tests: npm test -w backend (exit 0): Test Files 2 passed (2), Tests 22 passed (22)
Build: npm run build (exit 0): backend tsc OK; web vite build "built in 3.00s"
Lint: not configured: no "lint" script in package.json or backend/package.json
Deviations: none
Questions: none`;

const QA_PASS_ROUND_1 = `PASS
REPORT SBX-007 | qa | PASS
Branch: card/SBX-007-notes-routes-plugin @ 6edbe09
Tests: npm test -w backend (exit 0)
 Test Files  2 passed (2)
      Tests  22 passed (22)
Build: npm run build (exit 0)
 backend tsc -p tsconfig.json OK; web tsc --noEmit && vite build: 108 modules transformed, "built in 2.89s"
Lint: not configured (no lint script)
Checklist: all 9 items met.
- 1: extractText and GET/POST /notes live in backend/src/notes-routes.ts (FastifyPluginAsync with clock option); removed from app.ts (git diff).
- 2: buildApp keeps isReady/clock, health route unchanged, registers notesRoutes with { clock } inside the /api/v1 prefix.
- 3-6: handler bodies are moved verbatim (sort createdAt desc, _id desc; 201 with clock createdAt; 400 for non-string text; toNoteDto with injected clock); the 22 existing tests pass unchanged.
- 7: health route untouched; its tests pass.
- 8: git diff main...HEAD on contracts/ is empty; no new endpoint, rule or DELETE.
- 9: diff on test files and package-lock.json is empty (only app.ts and notes-routes.ts changed); tests and build pass.
Contract check: ok (unchanged)
Notes: none`;

const DEV_DONE_ROUND_2 = `REPORT SBX-007 | backend-dev | DONE (round 2, real command output, no code change)
Branch: card/SBX-007-notes-routes-plugin @ 6edbe09 (working tree clean, nothing committed)
Summary: Re-ran test and build on HEAD 6edbe09 and pasted the output verbatim.

Tests: npm test -w backend 2>&1 | tail -n 25 (exit 0)
${FENCE}
> backend@0.1.0 test
> vitest run


 RUN  v5.1.2 C:/Users/odeli/agents-sandbox/backend


 Test Files  2 passed (2)
      Tests  22 passed (22)
   Start at  16:34:19
   Duration  8.57s (import 69%, tests 30%, transform 1%)

EXIT=0
${FENCE}

Build: npm run build 2>&1 | tail -n 25 (exit 0)
${FENCE}
> build
> npm run build --workspaces --if-present


> backend@0.1.0 build
> tsc -p tsconfig.json


> web@0.1.0 build
> tsc --noEmit && vite build

vite v7.3.8 building client environment for production...
transforming...
✓ 108 modules transformed.
rendering chunks...
computing gzip size...
dist/index.html                0.33 kB │ gzip:  0.24 kB
dist/assets/index-CVqRTaJ0.js  261.28 kB │ gzip: 83.14 kB
✓ built in 2.93s
EXIT=0
${FENCE}
(ANSI color codes removed from the vite lines; text is otherwise unchanged.)

Lint: not configured: no \`lint\` script found in root or backend package.json (looked for \`npm run lint\`)
Deviations from spec/contract: none
Questions: none`;

const QA_TESTS_OUTPUT = `> backend@0.1.0 test
> vitest run

 RUN  v5.1.2 C:/Users/odeli/agents-sandbox/backend

 Test Files  2 passed (2)
      Tests  22 passed (22)
   Start at  16:35:20
   Duration  7.68s (import 63%, tests 35%, transform 1%)
EXIT 0`;

const QA_BUILD_OUTPUT = `> build
> npm run build --workspaces --if-present

> backend@0.1.0 build
> tsc -p tsconfig.json

> web@0.1.0 build
> tsc --noEmit && vite build

vite v7.3.8 building client environment for production...
transforming...
✓ 108 modules transformed.
rendering chunks...
computing gzip size...
dist/index.html                0.33 kB │ gzip:  0.24 kB
dist/assets/index-CVqRTaJ0.js  261.28 kB │ gzip: 83.14 kB
✓ built in 2.65s
EXIT 0`;

const QA_CHECKLIST = `Lint: not configured: no lint script in root or backend package.json
Checklist:
- [x] 1 extractText and GET/POST /notes in a notes route plugin, removed from app.ts: backend/src/notes-routes.ts exports notesRoutes (FastifyPluginAsync with clock option) containing extractText and both handlers; git diff --stat main...HEAD shows only app.ts (-19) and notes-routes.ts (+27).
- [x] 2 buildApp keeps isReady/clock, registers plugin under /api/v1 with { clock }, health stays: app.ts lines 11-31.
- [x] 3 AC-8 list newest first: handler sorts { createdAt: -1, _id: -1 }; existing tests pass.
- [x] 4 AC-9 empty list returns 200 and []: handler returns mapped array; existing tests pass.
- [x] 5 AC-4/AC-7 POST 201, createdAt from clock, appears in list: reply.code(201), createdAt: now from clock(); tests pass.
- [x] 6 Clock/deletable unchanged, bad text gives 400: toNoteDto(note, now) with injected clock; undefined text gives 400.
- [x] 7 AC-1..3 health unchanged: route still in app.ts; health tests pass (22/22).
- [x] 8 contracts/openapi.yaml unchanged, no new endpoint/DELETE: diff main...HEAD touches only the two src files.
- [x] 9 tests unchanged, tests and build pass: no test files or lockfile in diff; exit 0 for both commands.
Contract check: ok (unchanged)
Notes: none`;

const QA_PASS_ROUND_2 = `PASS
REPORT SBX-007 | qa | PASS (round 2)
Branch: card/SBX-007-notes-routes-plugin @ 6edbe09
Dev REPORT check: round-2 dev REPORT contains real pasted output with exit codes for test and build, and a "not configured" lint line. Output rule satisfied.
Tests: npm test -w backend (exit 0)
${QA_TESTS_OUTPUT}
(this is the complete command output; it is shorter than 15 lines)
Build: npm run build (exit 0)
${QA_BUILD_OUTPUT}
(ANSI color codes removed)
${QA_CHECKLIST}`;

const QA_PASS_ROUND_2_FIXED = `PASS
REPORT SBX-007 | qa | PASS (round 2)
Branch: card/SBX-007-notes-routes-plugin @ 6edbe09
Dev REPORT check: ok (${DEV_DONE_ID})
Tests: npm test -w backend (exit 0)
${FENCE}
${QA_TESTS_OUTPUT}
${FENCE}
Build: npm run build (exit 0)
${FENCE}
${QA_BUILD_OUTPUT}
${FENCE}
(ANSI color codes removed)
${QA_CHECKLIST}`;

const CTO_SUMMARY = `Summary: Round 2. The backend-dev round-2 REPORT now contains the real verbatim output of \`npm test -w backend\` (2 files, 22 tests passed, EXIT=0) and \`npm run build\` (backend tsc, web tsc + vite build, EXIT=0) at 6edbe09. Lint is reported in the allowed "not configured" form. The output rule is met. I reviewed \`git diff main...card/SBX-007-notes-routes-plugin\` (1 commit, 2 files): the refactor keeps behavior and stays inside the card scope.`;

const CTO_BODY = `ADRs: none (checked against 0004 Accepted, 0007 Accepted)
Contract: none (no diff under contracts/)
Cards: n/a
Review findings:
1. backend/src/notes-routes.ts:8-11: \`extractText\` was moved unchanged. OK.
2. backend/src/notes-routes.ts:13-27: \`notesRoutes\` is a \`FastifyPluginAsync<NotesRoutesOptions>\` that takes \`clock\`. The GET handler (sort \`createdAt: -1, _id: -1\`, \`toNoteDto(note, clock())\`) and the POST handler (400 on non-string text, 201 with the clock's createdAt) match the code removed from main's app.ts. ADR-0004 deletable and DTO mapping still go through \`toNoteDto\` with the injected clock. OK.
3. backend/src/app.ts:23-34: buildApp keeps \`isReady\`/\`clock\` (app.ts:10-20). The health route at app.ts:25-29 is unchanged. Notes are registered with \`await api.register(notesRoutes, { clock })\` (app.ts:31) inside the \`/api/v1\` prefix scope, so the paths stay \`/api/v1/notes\`. OK.
4. Scope: there is no diff in backend/test, contracts/openapi.yaml or package-lock.json. No DELETE, new endpoint or validation rule was added. ADR-0007 integration tests pass unchanged. OK.
5. Non-blocking (no change required for this card): backend/src/notes-routes.ts:5 declares \`clock: () => Date\`, which repeats the \`Clock\` type exported at backend/src/app.ts:8. A follow-up could move \`Clock\` to a shared module, or use \`import type { Clock }\`, so the type has one source.
Decisions for owner: none`;

const CTO_APPROVED_ROUND_2 = `APPROVED
REPORT SBX-007 | cto | APPROVED
${CTO_SUMMARY}
${CTO_BODY}`;

const CTO_APPROVED_ROUND_2_FIXED = `APPROVED
REPORT SBX-007 | cto | APPROVED
${CTO_SUMMARY}
Dev REPORT check: ok (ari:cloud:trello::action/${DEV_DONE_ID})
${CTO_BODY}`;

const fenced = (lines) => [FENCE, ...lines, FENCE].join("\n");

const SYNTHETIC_BUILD = [
  "Build: npm run build -w web (exit 0)",
  fenced(["> tsc --noEmit && vite build", "✓ 108 modules transformed.", "✓ built in 2.00s"]),
].join("\n");

const syntheticOutputs = ({ testsExit = 0, testLines, build, lint } = {}) => [
  `Tests: npm test -w web (exit ${testsExit})`,
  fenced(testLines ?? [" RUN  v5.1.2", " Test Files  1 passed (1)", "      Tests  4 passed (4)", "   Duration  1.2s", "EXIT=0"]),
  build ?? SYNTHETIC_BUILD,
  lint ?? "Lint: not configured: npm run lint",
];

const syntheticDone = (options) => [
  "REPORT SBX-900 | web-dev | DONE",
  "Branch: card/SBX-900-x @ abc1234",
  ...syntheticOutputs(options),
  "Questions: none",
].join("\n");

const syntheticQaPass = ({ devCheck = HUMAN_DEV_CHECK, ...options } = {}) => [
  "REPORT SBX-901 | qa | PASS",
  "Branch: card/SBX-901-x @ abc1234",
  devCheck,
  ...syntheticOutputs(options),
  "Contract check: ok (unchanged)",
].join("\n");

const syntheticCtoApproved = ({ devCheck = HUMAN_DEV_CHECK } = {}) => [
  "REPORT SBX-901 | cto | APPROVED",
  "Summary: synthetic review of a human card.",
  devCheck,
  "Decisions for owner: none",
].join("\n");

const runHook = (payload) =>
  spawnSync(process.execPath, [HOOK_PATH], { input: JSON.stringify(payload), encoding: "utf8" });

const assertRejected = (text, expectedError) => {
  const result = validateReport(text);
  assert.equal(result.checked, true);
  assert.ok(result.errors.length > 0, "expected errors");
  if (expectedError) assert.ok(result.errors.includes(expectedError), `missing "${expectedError}" in ${JSON.stringify(result.errors)}`);
};

const assertAccepted = (text) => assert.deepEqual(validateReport(text), { checked: true, errors: [] });

const assertUnchecked = (text) => assert.deepEqual(validateReport(text), { checked: false, errors: [] });

test("SBX-007 round-1 dev DONE is rejected", () => {
  assertRejected(DEV_DONE_ROUND_1, 'Tests: missing "(exit N)"');
  assertRejected(DEV_DONE_ROUND_1, "Build: output is not in a fenced block");
});

test("SBX-007 round-1 qa PASS is rejected", () => {
  assertRejected(QA_PASS_ROUND_1, "Tests: output is not in a fenced block");
  assertRejected(QA_PASS_ROUND_1, DEV_CHECK_ERROR);
});

test("SBX-007 round-2 dev DONE as posted is accepted", () => assertAccepted(DEV_DONE_ROUND_2));

test("SBX-007 round-2 qa PASS as posted is rejected", () => {
  assertRejected(QA_PASS_ROUND_2, DEV_CHECK_ERROR);
  assertRejected(QA_PASS_ROUND_2, "Tests: output is not in a fenced block");
});

test("SBX-007 round-2 qa PASS with dev check and fenced output is accepted", () => assertAccepted(QA_PASS_ROUND_2_FIXED));

test("SBX-007 round-2 cto APPROVED as posted is rejected", () =>
  assertRejected(CTO_APPROVED_ROUND_2, DEV_CHECK_ERROR));

test("SBX-007 round-2 cto APPROVED with dev check line is accepted", () => assertAccepted(CTO_APPROVED_ROUND_2_FIXED));

test("DONE with (exit 1) is rejected", () => assertRejected(syntheticDone({ testsExit: 1 }), "Tests: exit 1 is not 0"));

test("DONE with Lint not configured is accepted", () => assertAccepted(syntheticDone()));

test("DONE with fenced lint output is accepted", () =>
  assertAccepted(syntheticDone({ lint: `Lint: npm run lint (exit 0)\n${fenced(["> eslint ."])}` })));

test("DONE with unfenced lint output is rejected", () =>
  assertRejected(
    syntheticDone({ lint: "Lint: npm run lint (exit 0)\nno problems" }),
    'Lint: need "(exit 0)" with fenced output or "not configured: <command looked for>"',
  ));

test("fenced Tests block with 3 lines is rejected", () =>
  assertRejected(
    syntheticDone({ testLines: [" Test Files  1 passed (1)", "      Tests  4 passed (4)", "EXIT=0"] }),
    "Tests: fenced output has 3 non-empty lines, need 5",
  ));

test("Tests block without a count line is rejected", () =>
  assertRejected(syntheticDone({ testLines: ["a", "b", "c", "d", "e"] }), "Tests: no pass/fail count line"));

test("qa PASS on a human card with n/a dev check is accepted", () => assertAccepted(syntheticQaPass()));

test("cto APPROVED on a human card with n/a dev check is accepted", () => assertAccepted(syntheticCtoApproved()));

test("wrong n/a dev check variants are rejected", () => {
  for (const devCheck of ["Dev REPORT check: n/a", "Dev REPORT check: n/a (docs card)", "Dev REPORT check: N/A (human card)"]) {
    assertRejected(syntheticQaPass({ devCheck }), DEV_CHECK_ERROR);
    assertRejected(syntheticCtoApproved({ devCheck }), DEV_CHECK_ERROR);
  }
});

test("qa PASS with docs-only build line and no build block is accepted", () =>
  assertAccepted(syntheticQaPass({ build: DOCS_ONLY_BUILD })));

test("dev DONE with docs-only build line is rejected", () =>
  assertRejected(syntheticDone({ build: DOCS_ONLY_BUILD }), 'Build: missing "(exit N)"'));

const syntheticCtoDone = (options) => syntheticDone(options).replace("SBX-900 | web-dev | DONE", "SBX-900 | cto | DONE");

test("cto DONE with real output is accepted", () => assertAccepted(syntheticCtoDone()));

test("cto DONE without fenced output is rejected", () =>
  assertRejected(
    "REPORT SBX-900 | cto | DONE\nBranch: chore/x @ abc1234\nTests: node --test (exit 0)\nBuild: npm run build (exit 0)\nLint: not configured: npm run lint",
    "Tests: output is not in a fenced block",
  ));

test("cto DONE with (exit 1) is rejected", () => assertRejected(syntheticCtoDone({ testsExit: 1 }), "Tests: exit 1 is not 0"));

test("cto DONE with docs-only build line is rejected like a dev DONE", () =>
  assertRejected(syntheticCtoDone({ build: DOCS_ONLY_BUILD }), 'Build: missing "(exit N)"'));

test("cto DONE does not need a Dev REPORT check line", () =>
  assert.equal(validateReport(syntheticCtoDone()).errors.includes(DEV_CHECK_ERROR), false));

test("cto APPROVED is still checked only for the dev check line", () => {
  assertRejected(syntheticCtoApproved({ devCheck: "" }), DEV_CHECK_ERROR);
  assertAccepted(syntheticCtoApproved());
});

test("non-gated comments are not checked", () => {
  assertUnchecked("CHANGES REQUESTED\nREPORT SBX-007 | cto | CHANGES REQUESTED\nSummary: missing output");
  assertUnchecked("FAIL\nREPORT SBX-007 | qa | FAIL\nTests: npm test (exit 1)");
  assertUnchecked("MOVED In Progress → Code Review & Test: backend-dev DONE at 6edbe09");
  assertUnchecked("READY\nREPORT SBX-007 | pm | READY\nAcceptance Criteria: 9");
});

test("hook denies a bad DONE comment", () => {
  const result = runHook({
    tool_name: "mcp__claude_ai_Trello__trelloWriteCard",
    tool_input: { action: "add_comment", text: DEV_DONE_ROUND_1 },
  });
  assert.equal(result.status, 0);
  const output = JSON.parse(result.stdout);
  assert.equal(output.hookSpecificOutput.hookEventName, "PreToolUse");
  assert.equal(output.hookSpecificOutput.permissionDecision, "deny");
  assert.match(
    output.hookSpecificOutput.permissionDecisionReason,
    /^report-guard: REPORT SBX-007 \| backend-dev \| DONE rejected: .+\. Fix the REPORT per your agent file and repost; never shorten or invent output\.$/,
  );
});

test("hook ignores non-comment actions", () => {
  const result = runHook({
    tool_name: "mcp__claude_ai_Trello__trelloWriteCard",
    tool_input: { action: "move", text: DEV_DONE_ROUND_1 },
  });
  assert.equal(result.status, 0);
  assert.equal(result.stdout, "");
});
