---
name: run-card
description: Run one Trello card through the full flow (pm criteria → dev → qa → cto review → pm spec check → Done), then stop and summarize. Run by the ceo in the main session.
argument-hint: <CARD-ID or card URL>
disable-model-invocation: true
---

# /run-card

Card: $ARGUMENTS

Run as the ceo. Read **Project Config** in `CLAUDE.md`. Only you move the card; every move gets a `MOVED` comment. Any `BLOCKED` or owner decision (Ground Rule 10) → move to `Blocked`, present the question to the owner, stop.

0. **Ownership and sync** — identify the current partner from the GitHub login (`gh api user --jq .login`) per Project Config > Card ownership (not Trello `get_me`), and read the card's `**Owner:**` line:
   - Owner empty (`—`, blank, or no Owner line): write `**Owner:** <partner>` into the card description, changing nothing else, comment `CLAIMED by <partner>`, then continue.
   - Owner is the current partner: continue.
   - Owner is someone else: stop and report.
   Trello card members are not required. Then pull `main` per Project Config > Git.
1. **Preconditions** — read the card. Verify: linked spec is `Status: Approved` (either status-line form, Ground Rule 2); all `Depends on` cards are in `Done`; contract covers the scope; card names an Agent and a Branch. If not, stop and report what is missing.
2. **Criteria** — if the card has no `Acceptance Criteria` checklist, delegate to `pm`. On `READY`, move the card to `Ready`.
3. **Implementation** — create the branch (and a worktree if another dev is running) per Project Config > Git, move to `In Progress`, delegate to the agent named in the card with a brief in the ceo Brief Format (base commit, working directory, Read list). On `DONE`, move to `Code Review & Test`.
4. **Verification** — delegate to `qa` and `cto` (review) in parallel.
   - `FAIL` or `CHANGES REQUESTED` → move to `In Progress`, send the findings back to the dev, repeat from step 3. After 2 failed rounds, stop and ask the owner.
5. **Spec check** — on `PASS` + `APPROVED`, delegate to `pm` for the end-of-card check. On `SPEC OK`, the `pm` also ticks every Definition of Done item that is met and marks each remaining item "not applicable" with a one-line comment on the card, except "PR reviewed and approved by the other partner" and "CI green", which are ticked in step 7; then move to `Done`. On `SPEC GAP`, stop and ask the owner.
6. **Stop** — summarize in the ceo REPORT format, including the branch and commits, and ask the owner for approval to push and open the PR.
7. **Push and PR** — only after the owner's approval: rebase if `main` moved, re-run tests and build, push the card branch, open the PR and record it on the card, all per `docs/agents/push-and-pr.md`. Never merge. After a human merges the PR, have the `pm` tick the Definition of Done items "PR reviewed and approved by the other partner" and "CI green" on the card, then pull `main` and delete the local branch.
