# SmartSpend — Instructions for Claude

SmartSpend is a personal-finance app: a **Kotlin Android app (the primary product)** and a secondary **React + TypeScript web client**, sharing one **Node.js (TypeScript, Fastify) + MongoDB** backend. Slice 1 = server + Android only (ADR-0011). Built with Spec-Driven Development by a two-person team working on separate computers, with AI agents doing most implementation.

Humans: the full read-first list, the team Git workflow and the Trello token helper are in `docs/CONTRIBUTING.md`.

## What to read (agents)

Read what your task needs, not every document. Most of each large file is unrelated to a single card.

1. This file (loaded automatically).
2. The **Read list** in the ceo's brief: the spec sections (§), ADRs and contract operations for this card.
3. Dev and cto agents, for implementation and code review: `docs/AI_IMPLEMENTATION_GUIDE.md` §3–§4 (architecture and AI rules).
   Its §1 read-first list is for a human-driven assistant; for agent-run cards the Read list replaces it.
4. `api/openapi.yaml` (large): read only the paths and schemas the card uses (Grep for the path or schema name,
   then Read that range). Read the whole file only for a card that changes the contract.
5. Planning work only (/idea, /adopt, breakdown, /standup): `docs/decisions/README.md` and `docs/plan/slice-1-backlog.md`.

If you need context that is not on your list (another spec section, an ADR, `docs/PROJECT_BOOK.md`), read it rather
than guess, and name it in your REPORT summary so the ceo can add it to future briefs.

An **Accepted ADR is binding**; never re-decide it silently. If a needed decision is not in a spec or ADR and has no
cto/pm recommendation, **stop and ask**; either way, record it (a new ADR when it is material, Ground Rule 10).

## Hard rules

- **Never use real financial data** — not in the repo, not in prompts, not in fixtures (ADR-0003). Only synthetic fixtures.
- **Never print, log, or commit secrets** (Trello token, API keys, passwords, session tokens).
- Contract first: change `api/openapi.yaml` before server or client code.
- Do not commit to `main`. Do not merge PRs — the other partner reviews and merges.
- Never rewrite authorship (`--author`, `--reset-author` on someone else's commit, rewriting pushed history).
- Shared files (`api/openapi.yaml`, `CLAUDE.md`, CI workflows, root `package.json`, Gradle/NavHost): change them only
  in the card that needs it, keep the change minimal, and call it out in the PR description.
- Small PRs: aim for under ~400 changed lines (not counting generated code and lockfiles). If a card will clearly
  exceed that, report it to the ceo so the owner can split it. No squashing, no artificial commit splitting.

---

# Agent Team

The agent team is defined in `.claude/agents/` and works by Spec-Driven Development.
The main session runs as the ceo agent (set by "agent": "ceo" in .claude/settings.json, or claude --agent ceo).
If the session is not running as ceo, read .claude/agents/ceo.md and act by it.

Agent files are generic. Everything project-specific lives in **Project Config** below. Agents must read it before acting.
Agents use the Trello connector in Claude (the shared Claude account; see Card ownership), never the token helper.
A Blocked list exists; the ceo moves cards there when an agent reports BLOCKED.

## Project Config

### Identity
Project name: SmartSpend
Card ID prefix: S1- for slice 1 (cards are named S1-NN <title>, e.g. S1-07 Fastify app). Later slices use S2-, S3-, ...

### Stack
Backend: Node.js + TypeScript + Fastify + MongoDB (see ADR-0005).
Android: Kotlin + Jetpack Compose + Material 3 + Hilt, min SDK 26; models generated from api/openapi.yaml (see ADR-0011).
Web: React + TypeScript (Vite) - secondary client, inactive in slice 1 (ADR-0011).
UI languages: Hebrew + English with RTL (ADR-0002).
Real user data is not allowed in the repository or in fixtures (ADR-0003).

### Repository Layout (npm workspaces)
| Path | Purpose | Owner agent |
|------|---------|-------------|
| server | API server | backend-dev |
| android | Android client (Gradle project, not an npm workspace) | android-dev |
| web | Web client (demo-only, ADR-0027) | web-dev |
| api/openapi.yaml | API contract | cto |
| docs/specs/ | Feature specs | pm |
| docs/decisions/ | ADRs (NNNN-title.md) | cto |
| docs/reports/ | Reports (adoption, audits) | pm, cto |
| docs/plan/slice-1-backlog.md | Slice 1 card list (source of truth for cards) | cto |

### Platforms
| Platform | Directory | Agent | Active |
|----------|-----------|-------|--------|
| backend | server | backend-dev | yes |
| android | android | android-dev | yes |
| web | web | web-dev | yes |

### Commands
Backend commands run from the repository root; S1-16 adds the Android commands.
| Purpose | Command |
|---------|---------|
| Test hooks | node --test .claude/hooks/report-guard.test.mjs |
| Lint | npm run lint |
| Format check | npm run format:check |
| Type-check | npm run typecheck |
| Test | npm test |
| Build | npm run build |
| Contract check | npm run contract:lint |
| Web type-check (from root) | npm run typecheck -w web |
| Web test (from root) | npm test -w web |
| Web build (from root) | npm run build -w web |
| Web stale API types check (from root) | npm run check:types -w web |
| Android format check (from android/) | ./gradlew --console=plain ktlintCheck |
| Android lint (from android/) | ./gradlew --console=plain lint |
| Android test (from android/) | ./gradlew --console=plain testDebugUnitTest |
| Android build (from android/) | ./gradlew --console=plain assembleDebug |

Running commands without wasting time or context:
- While iterating, run only what you are changing: `npx vitest run --root server test/<file>.test.ts`,
  `npx tsc --noEmit -p server`. Run the full Lint, Type-check, Test and Build commands once, on the final commit,
  for the REPORT. Don't re-run a full command that already passed on the same commit.
- Read long output from its end: the failures and the summary/count line are what matter. The REPORT still needs
  the last 15+ lines of real output with the exit status.
- When Android commands are added (S1-16), they run Gradle with `--console=plain` and only the module's own tasks;
  keep the Gradle daemon and build cache on.

Android commands need JAVA_HOME and ANDROID_HOME. Each partner sets both on her own machine
(.claude/settings.local.json, which is git-ignored); no machine-specific path belongs in this file.
If either is unset in the agent shell, stop and report BLOCKED; never guess a path.

Environment variables: see .env.example once it exists. Never commit .env.

### Trello
Board: "SmartSpend" - https://trello.com/b/L1VKJguv/smartspend
Lists (fixed, never create others): Backlog (Mini-Specs), Spec & Design, Ready, In Progress, Code Review & Test, Blocked, Done, Future / Out of Scope
Cards in Future / Out of Scope are epics for later slices; never run or move them without the owner.
Labels (managed by the owners): Server, Android, Web, Contract, Core / Must Have, Tech / Chore, Decision, AI & Data
`docs/plan/slice-1-backlog.md` is the source of truth for cards: change the file (in a PR), then sync the board.

### Team and GitHub
Two partners share this repository, each on her own machine with her own Claude Code session, Trello login and GitHub login:
  Odelia Nakache - GitHub odelia50872, Trello odelianakache
  Faigy Rosenfeld - GitHub Faigy-Rosenfeld, Trello faigyrosenfeld
Each partner is "the owner" for the cards she owns; decisions on specs and ADRs are made by both.
Remote: origin = https://github.com/Faigy-Rosenfeld/SmartSpend. The GitHub CLI gh must be installed and logged in with the partner's own account.
main is protected on GitHub: no direct pushes, no force-pushes; changes reach main only through a pull request
  approved by the other partner. Merging is done by a human on GitHub with "Rebase and merge". Agents never merge into main.

### Card ownership
This team shares one Claude account, so the Trello connector always acts as odelianakache.
Trello's get_me is NOT used to identify the partner.
The current partner is the GitHub CLI login on this machine (gh api user --jq .login):
  Faigy-Rosenfeld -> Trello owner faigyrosenfeld
  odelia50872     -> Trello owner odelianakache
Any other login, or gh not logged in: stop and report BLOCKED.
Before starting a card, read the card's **Owner:** line:
  - Owner is the current partner: continue.
  - Owner is empty (-, blank, or no Owner line): write **Owner:** <partner> into the description,
    changing nothing else, comment CLAIMED by <partner>, then continue.
  - Owner is someone else, or the card is marked shared: never take it; report it and stop.
Every Trello comment an agent posts ends with: (run by <partner>).
Trello card members are not required. Never add or remove card members.

### Git
Main branch: main. No direct work on main, no push to main, no merge into main.
Branch per card: exactly the name in the card's Branch field (e.g. s1-07-fastify-app).
Commit message: <CARD-ID>: <type>(<scope>): <imperative summary>, e.g. S1-07: feat(server): add pino redaction.
  Types follow Conventional Commits (feat, fix, docs, test, chore). One logical change per commit.
Before starting any card: git switch main and git pull --ff-only origin main with a clean working tree. If the pull
  is not a fast-forward, stop and ask the owner.
Card branch base: the updated main. If a dependency card is Done but its PR is not merged yet, branch from that
  dependency branch's last commit; the ceo names the base commit in the dev brief and on the card, and the PR
  description says which PR must be merged first.
Parallel devs: the first dev works in the repo root; each additional parallel dev works in a worktree the ceo creates:
  git worktree add .claude/worktrees/<CARD-ID> -b <branch> <base> (.claude/worktrees/ is git-ignored).
Push, PR and post-merge cleanup (ceo only): follow `docs/agents/push-and-pr.md`. Read it only at that step.
Process changes (agent files, CLAUDE.md, settings): branch chore/<slug>, commit type chore(agents). They follow
  the same push and PR flow; the PR contains the output of the test, build and Test hooks commands.

---

## Ground Rules (all agents)
1. Specs and ADRs are the source of truth. No implementation without an **Approved** spec and an API contract.
   If a card and a spec/ADR disagree, the spec/ADR wins.
2. Every spec starts with `Status: Draft` or `Status: Approved` as its first line. Every ADR starts with a title
   heading (`# ADR-NNNN — <title>`) followed by `- **Status:** Proposed | Accepted | Superseded` as the first line under it.
   A status line has one of two equivalent forms: `Status: X` or `- **Status:** X`.
   Every rule that reads or checks a spec or ADR status accepts both forms.
   Only the owners approve. The status line is changed by an owner, or by the pm (spec) / cto (ADR) when the ceo's
   brief quotes the owner's explicit instruction verbatim. The agent then adds, directly under the status line and in
   that file's form: `Approved-by: owner, <YYYY-MM-DD>, relayed by ceo: "<verbatim quote>"` (spec) or
   `- **Accepted-by:** owner, <YYYY-MM-DD>, relayed by ceo: "<verbatim quote>"` (ADR).
3. Every material decision (product behavior the user sees, a new or changed ADR, a change to an Approved spec) stops the flow and goes to the owner; other technical questions follow Ground Rule 10.
4. All agent files, specs, ADRs and reports are written in English.
5. **Only the ceo moves cards between lists.** Every other agent communicates through card comments (REPORT format); the ceo moves the card according to the comment.
6. Nobody archives or deletes cards without the owner's approval (enforced by .claude/hooks/trello-guard.mjs).
7. Order: Approved spec -> Accepted ADRs -> contract -> cards. No contract change and no cards while any ADR the spec relies on is Proposed.
8. REPORT comments are checked before posting by .claude/hooks/report-guard.mjs: dev DONE and cto DONE are rejected without the required output blocks, qa PASS without the output blocks and the Dev REPORT check line, and cto APPROVED without the Dev REPORT check line.
9. Only cards owned by the current Trello user are run, and nothing reaches main except through a pull request merged by a human (Project Config > Card ownership, Git).
10. For technical questions where the cto or pm gives a recommendation, follow it, record it, and list it in the SUMMARY under 'Decided by recommendation'. Stop and ask the owners only for: product behavior the user sees, changes to an Accepted ADR or Approved spec, pushes/PRs, and questions with no recommendation. Accepting a new ADR always stays an owner decision (Ground Rules 2 and 7).

## Card Template
Every card description follows this template:
Spec / ADR: docs/specs/NN-x.md §N, docs/decisions/NNNN-y.md
Scope: what this card delivers
Acceptance criteria: see checklist "Acceptance Criteria" (filled by pm from the spec)
Out of scope: what this card does not do
Depends on: <CARD-ID>, ... | -
Agent: pm | cto | backend-dev | android-dev | web-dev | human
**Owner:** <Trello username> | - (empty = /run-card claims it)
Branch: s<slice>-<NN>-<slug>
PR: - (filled when a PR exists)
Reviewer: the other partner (Trello username)

## Flows (skills in .claude/skills/)
| Command | What happens | Stops for owner |
|---------|--------------|-----------------|
| /idea <description> | pm writes Draft spec -> ceo shows open questions -> (approval) -> cto proposes ADRs -> (approval) -> cto writes contract and Backlog cards -> ceo shows board | after Draft, after ADRs, at the end |
| /adopt | pm + cto read existing specs, ADRs, board -> docs/reports/adoption-report.md. No existing document is changed | at the end |
| /run-card <ID> | check Owner + pull main -> pm (criteria) -> dev -> qa (incl. spec check) + cto review -> Done -> (approval) push + PR | at any owner decision (Ground Rule 10), at the end |
| /standup | ceo reports Done / In Progress / Blocked / awaiting owner decision | at the end |

## Card Lifecycle
Backlog -> (pm fills AC checklist, comments READY) -> Ready -> (ceo dispatches dev) -> In Progress -> (dev REPORT DONE) -> Code Review & Test -> (qa PASS incl. spec check + cto APPROVED) -> Done.
Any BLOCKED comment -> ceo moves the card to Blocked and asks the owner. qa FAIL or cto CHANGES REQUESTED -> back to In Progress.
Done -> (owner approves) -> ceo pushes the branch and opens a PR -> the other partner approves and merges on GitHub ("Rebase and merge") -> ceo pulls main and deletes the local branch.
