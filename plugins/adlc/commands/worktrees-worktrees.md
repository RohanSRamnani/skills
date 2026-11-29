---
description: View, create, and clean up worktrees using gtr. Dashboard for all active agent sessions.
disable-model-invocation: false
---

# /worktrees:worktrees

Your worktree control panel. See what's running, create new ones, and clean up finished work.

## Check gtr is installed first

```bash
git gtr --version
```

If not installed, tell user: "gtr isn't installed. Run `/worktrees:setup-gtr` first."

---

## Show current worktree status

Run:
```bash
git worktree list
git gtr config list
```

Display a clean summary:

```
Active Worktrees
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
[main]         /path/to/project      (main branch)
[adlc/auth]    ~/worktrees/auth      feat/auth-slice    ← agent running
[adlc/ui]      ~/worktrees/ui        feat/ui-slice      ← agent running
[adlc/tests]   ~/worktrees/tests     feat/tests-slice   ← complete?
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Worktrees dir: ~/worktrees
Copy files: .env, .env.local, *.local.md
Post-create hook: just install
```

Then ask: "What do you want to do? (status / create / remove / clean-all)"

---

## If they say "status"

For each worktree, check:
```bash
cd [worktree-path] && git log main..[branch] --oneline
```

Show:
- How many commits ahead of main
- Last commit message
- Whether the ADLC slice spec's acceptance criteria appear to be met (check for test files, commit message format)

---

## If they say "create"

Ask: "What's the slice name?" (e.g., `payment-flow`)

Then create using gtr:
```bash
git gtr create [slice-name]
```

gtr will automatically:
- Create the worktree at `~/worktrees/[slice-name]`
- Copy `.env` and local config files
- Run `just install`

Confirm creation and show the path.

---

## If they say "remove [name]"

Check for uncommitted changes first:
```bash
cd ~/worktrees/[name] && git status
```

If clean:
```bash
git worktree remove ~/worktrees/[name]
```

If dirty — warn: "This worktree has uncommitted changes. Still remove? (yes/no)"

Note: removing the worktree does NOT delete the branch.

---

## If they say "clean-all"

Find all worktrees where the branch has been merged into main:
```bash
git worktree list | grep -v "(bare)"
# For each, check: git branch --merged main | grep [branch]
```

List the merged ones and ask: "These worktrees are fully merged and can be removed: [list]. Remove all? (yes/no)"

---

## Worktree naming convention

ADLC agent worktrees: `adlc/[slice-name]`  
Manual feature work: `feat/[name]`  
Quick tasks: `quick/[slug]`

All live in `~/worktrees/` (or `../worktrees/` per repo config).
