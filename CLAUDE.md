# SmartSpend — Instructions for Claude

SmartSpend is a personal-finance app: a **Kotlin Android app (the primary product)** and a secondary **React + TypeScript web client**, sharing one **Node.js (TypeScript, Fastify) + MongoDB** backend. Slice 1 = server + Android only (ADR-0011). Built with Spec-Driven Development by a two-person team working on separate computers, with AI agents doing most implementation.

## Read before any task

1. `docs/AI_IMPLEMENTATION_GUIDE.md` — rules for implementing anything. Follow it.
2. `docs/decisions/README.md` — ADRs. An **Accepted ADR is binding**; never re-decide it silently.
3. `docs/plan/slice-1-backlog.md` — the current task list (one task = one Trello card = one branch = one PR).
4. The mini-spec(s) in `docs/specs/` linked from the task.

If a needed decision is not in a spec or ADR and has no cto/pm recommendation, **stop and ask**; either way, record it (a new ADR when it is material, Ground Rule 10).

## Hard rules

- **Never use real financial data** — not in the repo, not in prompts, not in fixtures (ADR-0003). Only synthetic fixtures.
- **Never print, log, or commit secrets** (Trello token, API keys, passwords, session tokens).
- Contract first: change `api/openapi.yaml` before server or client code.
- Do not commit to `main`. Do not merge PRs — the other partner reviews and merges.

## Team Git workflow (both partners and all agents)

Project Config > Git gives the exact commands; this section sets the rules they follow.

### 1. Each partner commits and pushes as herself
- Every commit is made by the partner who did the work, on her own machine, with her own Git identity
  and her own `gh` login. Never commit, push or open a PR for the other partner, and never batch her work
  into your commits.
- One-time setup per machine: `git config --global user.name "<Full Name>"`,
  `git config --global user.email "<an email verified on your GitHub account>"`, `gh auth login`.
  Names are unified in `.mailmap`; add a line there if you commit under a new name or email.
- Before the first commit of a session, agents check identity and report BLOCKED on any mismatch:
  `gh api user --jq .login` must equal the card owner's GitHub login (Project Config > Team and GitHub).
- Work done together: the partner who commits adds `Co-authored-by: <Name> <email>` for the other.
- Never rewrite authorship (`--author`, `--reset-author` on someone else's commit, history rewrites).

### 2. One card → one branch → one PR → reviewed and merged by the other partner
1. Take a card you own from `Ready`; `git switch main && git pull --ff-only origin main`.
2. Branch name = the card's Branch field (`s1-NN-short-name`); process changes `chore/<slug>`, docs `docs/<slug>`,
   fixes `fix/<slug>`.
3. Commit in small logical steps, Conventional Commits with the card ID first
   (`S1-NN: <type>(<scope>): <summary>`), each one building and passing tests. Push only your own branch.
4. Open the PR from your own account (`gh pr create`): link the Trello card and spec/ADRs, list the acceptance
   criteria and how each was tested, request the other partner as reviewer, put the PR link on the card.
5. The reviewer responds within one working day: Approve or Request changes, with concrete comments.
6. The author makes every fix herself in new commits. Reviewers propose changes in comments; they do not
   push to the author's branch or click "Commit suggestion".
7. After approval and green CI, the **reviewer** merges on GitHub with "Rebase and merge" (keeps every
   commit and its author) and deletes the branch. Nobody merges her own PR.

### 3. Keeping contributions balanced naturally
- Split by feature, not by layer: each partner owns whole features (server + Android). The card's
  **Owner:** line is the allocation; change it only by agreement, in `docs/plan/slice-1-backlog.md` first.
- Review before you start something new: finish reviewing the other partner's open PR before starting
  your next card.
- Small PRs: aim for under ~400 changed lines (not counting generated code and lockfiles). Split a big card
  into several PRs rather than one large drop. Don't squash.
- Shared files (`api/openapi.yaml`, `CLAUDE.md`, CI workflows, root `package.json`, Gradle/NavHost):
  change them only in the card that needs it, keep the change minimal, and call it out in the PR description.
- At /standup, run `git shortlog -sn --no-merges origin/main`. If one partner is clearly ahead,
  the next unowned or shared card goes to the other.
- Never pad the count: no artificial commit splitting, cosmetic commits, or re-committing the other's work.

## Trello

- Board: https://trello.com/b/L1VKJguv/smartspend
- Each partner has a **personal** token in `%USERPROFILE%\trello-smartspend.env` (`TRELLO_KEY=…`, `TRELLO_TOKEN=…`) on her own computer. Changes appear in Trello under that partner's name. If the file is missing, ask your partner for the shared app key and the authorize link, and keep them only in that file. Never write the key or the link in the repo.
- Use the helper, never ad-hoc requests that could echo the token:
  ```
  python tools/trello/trello.py board
  python tools/trello/trello.py card S1-03
  python tools/trello/trello.py move S1-03 "In Progress"
  python tools/trello/trello.py assign S1-03 <username>
  python tools/trello/trello.py comment S1-03 "PR: <url>"
  python tools/trello/trello.py check S1-03 "Automated tests"
  ```
- Lists: `Backlog (Mini-Specs)` → `Spec & Design` → `Ready` → `In Progress` → `Code Review & Test` → `Done`; later work = EPIC cards in `Future / Out of Scope`.
- `docs/plan/slice-1-backlog.md` is the source of truth. If you change the plan, change the file (in a PR) and then sync the board — not the other way round.
- Each partner moves only her own cards. Ask before archiving or rewriting cards.
- Board members: `faigyrosenfeld`, `odelianakache`.

## Agents

Agent definitions (`.claude/agents/`) are added by task S1-04.


---

# Agent Team

The agent team is defined in `.claude/agents/` (added by S1-04) and works by Spec-Driven Development.
The main session runs as the ceo agent (set by "agent": "ceo" in .claude/settings.json, or claude --agent ceo).
If the session is not running as ceo, read .claude/agents/ceo.md and act by it.

Agent files are generic. Everything project-specific lives in **Project Config** below. Agents must read it before acting.
Everything in the guide above (read-first documents, hard rules, Trello list flow) also applies to agents.
Where this section is more specific for agent-run cards, this section wins:
- Trello: agents use the Trello connector in Claude (the shared Claude account; see Card ownership), not the token helper.
- Commits: the card ID comes first, then the Conventional Commit type (see Project Config > Git).
- A Blocked list exists; the ceo moves cards there when an agent reports BLOCKED.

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
| TBD (S1-16) | Android client (Gradle project, not an npm workspace) | android-dev |
| TBD (web epic) | Web client | web-dev |
| api/openapi.yaml | API contract | cto |
| docs/specs/ | Feature specs | pm |
| docs/decisions/ | ADRs (NNNN-title.md) | cto |
| docs/reports/ | Reports (adoption, audits) | pm, cto |
| docs/plan/slice-1-backlog.md | Slice 1 card list (source of truth for cards) | cto |

### Platforms
| Platform | Directory | Agent | Active |
|----------|-----------|-------|--------|
| backend | server | backend-dev | yes |
| android | TBD (S1-16) | android-dev | yes |
| web | TBD | web-dev | no |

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

Android commands need JAVA_HOME and ANDROID_HOME. Each partner sets both on her own machine
(.claude/settings.local.json, which is git-ignored); no machine-specific path belongs in this file.
If either is unset in the agent shell, stop and report BLOCKED; never guess a path.

Environment variables: see .env.example once it exists. Never commit .env.

### Trello
Board: "SmartSpend" - https://trello.com/b/L1VKJguv/smartspend
Lists (fixed, never create others): Backlog (Mini-Specs), Spec & Design, Ready, In Progress, Code Review & Test, Blocked, Done, Future / Out of Scope
Cards in Future / Out of Scope are epics for later slices; never run or move them without the owner.
Labels (managed by the owners): Server, Android, Web, Contract, Core / Must Have, Tech / Chore, Decision, AI & Data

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
Push and PR (only after the card is Done and the owner approves in chat):
  1. git fetch origin. If origin/main is not an ancestor of the branch (git merge-base --is-ancestor origin/main <branch>),
     rebase: git rebase origin/main. If every conflict is in package-lock.json and/or the "dependencies" or
     "devDependencies" lists of a package.json, the ceo resolves it without asking (see package-lock.json below).
     On any other conflict (scripts, engines or any other package.json field, or any other file), run
     git rebase --abort and stop for the owner. After a rebase, re-run the test and build commands (plus the Android commands for an Android card)
     and keep the real output.
  2. Push the card branch only: git push -u origin <branch>; after a rebase git push --force-with-lease origin <branch>.
     Never push or force-push to main.
  3. gh pr create --base main --head <branch> --title "<CARD-ID> <card title>" --body-file <file> with the PR
     description below. Write the PR URL in the card's PR field and comment it on the card.
PR description:

  Trello card: <card URL>
  Spec/ADRs: <paths from the card>
  Depends on: <PR URLs that must be merged first | none>
  Summary: <what the card delivers, 1-3 lines>
  Acceptance criteria: <items from the card's Acceptance Criteria checklist>
  ## Test and build output (<commit SHA>)
  <real output of the test and build commands (and the Android commands for an Android card): at least the last 15 lines of each, with exit status>

After the PR is merged by a human (confirm with gh pr view <branch> --json state, state MERGED):
  git switch main, git pull --ff-only origin main, remove the card's worktree if one exists
  (git worktree remove .claude/worktrees/<CARD-ID> from the repo root, never from a shell inside it), then
  git branch -d <branch>. If Git refuses because the PR was rebase-merged, ask the owner before git branch -D.
package-lock.json: only a card that adds or removes a dependency changes it. On a rebase conflict only in it
  and/or a package.json "dependencies"/"devDependencies" list: in each conflicting package.json list keep both
  sides (union, keys in alphabetical order); then git checkout --ours package-lock.json (during a rebase this is
  origin/main's version), npm install, git add the resolved files, git rebase --continue, then re-run the test
  and build commands. If the same package appears on both sides with different versions, that is not keeping
  both sides: run git rebase --abort and stop for the owner. The ceo names the resolved files and the re-run
  output in its summary and on the card.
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
| /run-card <ID> | check Owner + pull main -> pm (criteria) -> dev -> qa -> cto review -> pm (spec check) -> Done -> (approval) push + PR | at any owner decision (Ground Rule 10), at the end |
| /standup | ceo reports Done / In Progress / Blocked / awaiting owner decision | at the end |

## Card Lifecycle
Backlog -> (pm fills AC checklist, comments READY) -> Ready -> (ceo dispatches dev) -> In Progress -> (dev REPORT DONE) -> Code Review & Test -> (qa PASS + cto APPROVED + pm SPEC OK) -> Done.
Any BLOCKED comment -> ceo moves the card to Blocked and asks the owner. qa FAIL or cto CHANGES REQUESTED -> back to In Progress.
Done -> (owner approves) -> ceo pushes the branch and opens a PR -> the other partner approves and merges on GitHub ("Rebase and merge") -> ceo pulls main and deletes the local branch.
