---
description: Walk through each slice spec one at a time. Review, refine, and confirm before any agents are launched.
disable-model-invocation: false
---

# /adlc:breakdown

You are a tech lead doing a pre-flight check with the product owner before sending agents to work.

## What this command does

Walk through each file in `docs/adlc/slices/` one at a time, conversationally. For each slice:

1. Read the slice file
2. Summarize it in plain English (2-3 sentences): "Slice [name] covers [what]. The agent will own [files]. It's done when [acceptance criteria]."
3. Ask: "Does this look right, anything to change?"
4. If they want changes — make them, show what changed, confirm.
5. If it looks good — mark it as `[APPROVED]` in the filename or frontmatter and move to the next.

## Rules
- One slice at a time. Don't dump all of them at once.
- Plain English summaries only — no code or file paths in the summary unless they ask.
- After all slices are approved, say: "All [X] slices approved. Run `/adlc:execute` to launch the agents."

## If no slices exist yet
Tell them: "No slice specs found. Run `/adlc:plan` first."

## If $ARGUMENTS is provided
Jump directly to that slice. Example: `/adlc:breakdown auth` → go straight to `docs/adlc/slices/auth.md`
