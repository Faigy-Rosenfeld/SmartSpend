# Push, PR and post-merge cleanup (ceo only)

Moved here from `CLAUDE.md` > Project Config > Git so that other agents don't load it.
The ceo reads this file only at `/run-card` step 7 (push and PR), after a merge, or for a process-change PR.
All rules in `CLAUDE.md` still apply.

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
