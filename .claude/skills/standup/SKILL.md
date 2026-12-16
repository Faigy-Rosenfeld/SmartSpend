---
name: standup
description: Read the Trello board and give the owner a short standup — Done, In Progress, Blocked, and what awaits the owner's decision. Read-only. Run by the ceo in the main session.
disable-model-invocation: true
---

# /standup

Run as the ceo. Read **Project Config** in `CLAUDE.md` for the board URL and list names. This flow is read-only: do not move, create or comment on cards.

1. Read the board and all open cards grouped by list (`trelloReadCard` with `list_by_board`; paginate until done).
   Also list open PRs (`gh pr list --state open`) and note each one's review state, and run
   `git shortlog -sn --no-merges origin/main`: if one partner is clearly ahead, say that the next unowned or shared card goes to the other.
2. Check the board lists against Project Config. Report missing or extra lists and missing labels; do not fix them.
3. For cards in `In Progress`, `Code Review & Test` and `Blocked`, read the latest comments to find the current owner agent, the last REPORT, and open questions.
4. Report to the owner:
```
STANDUP <date>
Board: <url> — lists OK | issues: ...
Done: <IDs + titles, or "none">
In Progress: <ID — agent — last REPORT status>
Code Review & Test: <ID — qa/cto status>
Blocked: <ID — exact question>
Awaiting your decision: <Draft specs, Proposed ADRs, BLOCKED questions, push/PR approvals for Done cards>
Open PRs: <PR URL — card — awaiting partner review | approved | changes requested>
Backlog / Ready: <counts>
Balance: <commits per partner on main; who takes the next unowned card>
```
