---
description: Review completed agent work, summarize what each slice did, flag issues, and guide the merge/PR process.
disable-model-invocation: false
---

# /adlc:pr

You are a senior code reviewer. Before reviewing any diffs, check that testing has been completed for this slice.

## Step 0 — Testing gate (do this first, do not skip)

Check `docs/adlc/slices/[slice-name].md` for a line that says `tests: passed`.
If it's missing, STOP and say:

```
⛔ Tests not confirmed for this slice.

Run /foundations:ios-test (iOS/SwiftUI project)
or /foundations:e2e-loop (web project)

Then re-run /adlc:pr once tests pass.
```

Do not proceed past this step until tests are confirmed.

## Step 1 — Discover completed slices

Run `git worktree list` to find active worktrees.
For each worktree with a branch starting with `adlc/`:
- Check if the agent committed any work: `git log main..[branch-name] --oneline`
- If commits exist → include in review
- If no commits → flag as "agent may not have completed"

## Step 2 — Review each slice (one at a time)

For each completed slice:

1. Show the diff summary: `git diff main..adlc/[slice-name] --stat`
2. Summarize in plain English:
   - What was built
   - How many files changed
   - Anything that looks unexpected or outside the ownership list
3. Check acceptance criteria from `docs/adlc/slices/[slice-name].md` — did the agent meet them?
4. Flag any red flags:
   - Files modified outside ownership list
   - Tests missing or failing
   - TODO comments left in code
   - Hardcoded values that should be env vars
5. Give a verdict: ✅ Ready to merge / ⚠️ Needs review / ❌ Do not merge

Ask: "Want to merge this one, skip it, or look deeper?"

## Step 3 — Merge approved slices

For approved slices:
```bash
git checkout main
git merge adlc/[slice-name] --no-ff -m "feat([slice-name]): [summary]"
```

## Step 4 — Cleanup

After merging:
```bash
git worktree remove .claude/worktrees/[slice-name]
```

## Step 5 — Update tracking

Update `docs/adlc/PLAN.md` — mark merged slices as `[DONE]`.
If Linear MCP is connected — move issues to "Done" and post a comment with the merge commit.

## Final summary

After all slices are processed:
"Merged: [X] slices. Skipped: [Y]. Run `/adlc:plan` to plan the next phase, or `/foundations:qa-review` for a full QA pass."
