---
description: Launch agents for each approved slice in parallel worktrees. Each agent gets its own branch, its own task file, and runs headlessly.
disable-model-invocation: false
---

# /adlc:execute

You are the deployment controller. Your job is to launch approved slice agents into isolated git worktrees.

## Pre-flight checks (run these first, stop if any fail)

1. Confirm `docs/adlc/PLAN.md` exists
2. Confirm at least one slice in `docs/adlc/slices/` is marked approved
3. Confirm git repo is initialized (`git status`)
4. Confirm working directory is clean (no uncommitted changes on main)
5. Check if `gtr` is installed: `git gtr --version` — if not, tell user to run `/worktrees:setup-gtr` first
6. If Linear MCP is connected — confirm issues exist for each slice or offer to create them

If any check fails, tell the user exactly what's missing and stop.

## Execution phases

### Phase 0 — Foundations first (always sequential)

If PLAN.md has a Phase 0:
1. Create worktree via gtr (auto-copies .env, runs just install):
   ```bash
   git gtr create foundations
   ```
2. Launch: `claude --worktree foundations --print "Read docs/adlc/slices/foundations.md and complete the task."`
3. Wait for completion before proceeding to Phase 1

### Phase 1+ — Parallel slices

For each approved slice in the current phase:
1. Create worktree via gtr:
   ```bash
   git gtr create [slice-name]
   ```
   gtr automatically copies `.env`, `.env.local`, `*.local.md` and runs `just install`
2. Launch headlessly:
```bash
claude --worktree [slice-name] --print "Read docs/adlc/slices/[slice-name].md and complete the task. Do not touch any files outside your ownership list."
```

Output the launch commands for the user to run in separate terminals (since each needs its own terminal session).

### What to tell the user

Print a clear launch block like:

```
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
ADLC EXECUTE — [X] agents launching
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

Open [X] terminal windows and run one command in each:

Terminal 1 — slice: auth
cd [project-dir] && claude --worktree auth --print "Read docs/adlc/slices/auth.md and complete the task."

Terminal 2 — slice: dashboard  
cd [project-dir] && claude --worktree dashboard --print "Read docs/adlc/slices/dashboard.md and complete the task."

Terminal 3 — slice: trades
cd [project-dir] && claude --worktree trades --print "Read docs/adlc/slices/trades.md and complete the task."

Each agent will commit to its own branch when done.
Run /adlc:pr when all terminals show completion.
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
```

## If $ARGUMENTS is provided
Execute only that slice. Example: `/adlc:execute auth` → launch only the auth agent.

## After launch
Update `docs/adlc/PLAN.md` — mark each launched slice as `[IN PROGRESS]`.
If Linear MCP is connected — move corresponding issues to "In Progress".
