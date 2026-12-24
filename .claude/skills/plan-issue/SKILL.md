---
name: plan-issue
description: 'Use when the user wants to start or plan a GitHub issue of the Pote repo, such as "plan #3", "start issue 7", "bora pra #4" or an issue link. Goes from the issue to a plan ready for approval, on its own branch.'
---

# Plan Issue

Takes a Pote issue to a plan ready for approval. It chains four skills and holds only what is specific to this repo. Read each skill when its step starts, and follow it except where this file says otherwise.

No issue number or link: ask for it.

## 1. Branch: `start-ticket`

Only the user can invoke this skill, so read its file: `~/.claude/skills/start-ticket/SKILL.md`. Follow it in the current folder, stop conditions included. It was written for Jira, so here:

| In `start-ticket`               | In Pote                                                                                 |
| ------------------------------- | --------------------------------------------------------------------------------------- |
| Jira key and `getJiraIssue`     | Issue number and `gh issue view <N> --json title,body,labels,comments`                  |
| Look for `$KEY` in the branches | Look for `(^\|/)<N>-`                                                                   |
| `feature/SG-1234-slug`          | `<type>/<N>-<slug>`, with the type of the future commit: `feat`, `fix`, `chore`, `docs` |

With the branch created, run `source ~/.nvm/nvm.sh && nvm use && npm ci`.

### Worktree, only when the user asks for one

Never suggest or create one otherwise. It replaces the steps that switch to `main`, update it and create the branch. The check for an existing branch and the rules for the name still apply.

```bash
git fetch origin
git worktree add --no-track -b <type>/<N>-<slug> ../pote-issue-<N> origin/main
cd ../pote-issue-<N> && source ~/.nvm/nvm.sh && nvm use && npm ci
```

From here on, read the code in the worktree, not in the original folder.

## 2. Brief: `flagrare:intake`

Pass the issue link. The platform is GitHub, so read it with `gh`. Follow the issues it depends on and the ADRs it links.

Do not set the `/goal` that intake asks for: OMP refuses plan mode while a goal is set.

Ask the blocking questions as intake says. Skip its last prompt ("Proceed or stop"): with the brief ready, go straight to step 3.

## 3. Plan: `flagrare:atdd-plan`

Write the plan in plan mode. Steps 1 and 2 come before it, because plan mode is read-only and step 1 creates the branch.

- **Claude Code** (there is an `EnterPlanMode` tool): call it, and end with `ExitPlanMode`, as atdd-plan says.
- **OMP** (no such tool): only the user can turn plan mode on. If it is off, show the brief, ask the user to send the line below, and end the turn. In plan mode, follow OMP's own instructions to write the plan and propose it.

  ```
  /plan write the plan for #<N> from the brief above
  ```

Pass the whole brief. The plan starts with the folder and the branch where the work happens. The branch already exists, so the plan has no step to create it.

## 4. Finish Line: `plan-finish-line`

Load it before writing the end of the plan. Its section is the last one, with this Basic Package:

```markdown
### Basic Package

1. **Tests:** `source ~/.nvm/nvm.sh && nvm use && npm run verify`. All pass.
2. **Lint / format:** N/A: `verify` runs it.
3. **Static analysis:** N/A: `verify` runs it.
```

`verify` runs the lint, the format check, the types, the unit tests, the mutation tests and Playwright, on the Node version in `.nvmrc` (26). It replaces the commands that `plan-finish-line` would take from CI, because CI does not run the mutation tests. It runs again every time the Finish Line asks for the Basic Package.

If `package.json` has no `verify` script, tell the user before presenting the plan.

Base branch: `origin/main`. Ticket: `#<N>`, with `Closes #<N>` in the PR. No project board tracks this repo, so the ticket step only confirms that the PR is linked to the issue.

Then present the plan for approval. This skill ends there and writes no code.
