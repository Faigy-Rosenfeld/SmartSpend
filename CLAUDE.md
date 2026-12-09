# SmartSpend — Instructions for Claude

SmartSpend is a personal-finance app: a **Kotlin Android app (the primary product)** and a secondary **React + TypeScript web client**, sharing one **Node.js (TypeScript, Fastify) + MongoDB** backend. Slice 1 = server + Android only (ADR-0011). Built with Spec-Driven Development by a two-person team working on separate computers, with AI agents doing most implementation.

## Read before any task

1. `docs/AI_IMPLEMENTATION_GUIDE.md` — rules for implementing anything. Follow it.
2. `docs/decisions/README.md` — ADRs. An **Accepted ADR is binding**; never re-decide it silently.
3. `docs/plan/slice-1-backlog.md` — the current task list (one task = one Trello card = one branch = one PR).
4. The mini-spec(s) in `docs/specs/` linked from the task.

If a needed decision is not in a spec or ADR: **stop and ask**, then record it as a new ADR.

## Hard rules

- **Never use real financial data** — not in the repo, not in prompts, not in fixtures (ADR-0003). Only synthetic fixtures.
- **Never print, log, or commit secrets** (Trello token, API keys, passwords, session tokens).
- Contract first: change `api/openapi.yaml` before server or client code.
- Do not commit to `main`. Do not merge PRs — the other partner reviews and merges.

## Git workflow

- Branch per task: `s1-NN-short-name` (slice tasks), `docs/...`, `chore/...`, `fix/...`.
- Commits follow Conventional Commits: `feat(server): …`, `fix(web): …`, `docs(adr): …`, `chore(tools): …`, `test(server): …`. One logical change per commit.
- PR description: link the Trello card and spec/ADR, list acceptance criteria and how each was tested.
- Before starting work: `git pull` on `main` so you see the partner's merged changes.

## Trello

- Board: https://trello.com/b/L1VKJguv/smartspend
- Each partner has a **personal** token in `%USERPROFILE%\trello-smartspend.env` (`TRELLO_KEY=…`, `TRELLO_TOKEN=…`) on her own computer. Changes appear in Trello under that partner's name. If the file is missing, tell the user how to create it (shared app key `b756c762fef89fd57918e09c8e38ebdd`; authorize URL: `https://trello.com/1/authorize?expiration=never&name=SmartSpend%20Claude&scope=read,write&response_type=token&key=b756c762fef89fd57918e09c8e38ebdd`).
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
