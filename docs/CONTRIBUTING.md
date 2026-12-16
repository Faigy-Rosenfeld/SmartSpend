# Contributing to SmartSpend

How the two partners work together. Moved from `CLAUDE.md` so that agents don't load it on every run.

## Read before any task (people and a human-driven assistant)

Agent-run cards use the narrower read list in `CLAUDE.md` > What to read (agents).

1. `docs/AI_IMPLEMENTATION_GUIDE.md` — rules for implementing anything. Follow it.
2. `docs/decisions/README.md` — ADRs. An **Accepted ADR is binding**; never re-decide it silently.
3. `docs/plan/slice-1-backlog.md` — the current task list (one task = one Trello card = one branch = one PR).
4. The mini-spec(s) in `docs/specs/` linked from the task.

If a needed decision is not in a spec or ADR and has no cto/pm recommendation, **stop and ask**; either way, record it (a new ADR when it is material, Ground Rule 10).

## Team Git workflow (both partners and all agents)

The rules agents need from this section are repeated in `CLAUDE.md` (Hard rules, Project Config > Git and Card ownership).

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

## Trello (people)

Agents use the Trello connector in Claude, not this helper.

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

