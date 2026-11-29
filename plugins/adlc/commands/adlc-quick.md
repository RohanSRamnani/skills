---
description: Quick ad hoc task — skip the full planning flow. For small, isolated, clearly-defined work that doesn't need a slice spec.
disable-model-invocation: false
---

# /adlc:quick

For fast one-off tasks that don't need the full ADLC lifecycle.

## Usage
`/adlc:quick [task description]`

Example: `/adlc:quick add input validation to the login form`

## What this does

1. Take the task from $ARGUMENTS (or ask for it if not provided)
2. Ask 3 quick clarifying questions:
   - "Which files should the agent touch? (or say 'figure it out')"
   - "How do you know it's done?"
   - "Is there anything it absolutely should NOT change?"
3. Generate a minimal task spec inline (no file saved unless they ask)
4. Launch in a worktree:

```bash
claude --worktree quick-[task-slug] --print "[inline task spec]"
```

## When NOT to use this

If the task touches more than ~5 files or involves multiple parts of the codebase — use `/adlc:plan` instead. Quick tasks that turn into big tasks cause messy branches.

## After completion

Run `/adlc:pr quick-[task-slug]` to review and merge.
