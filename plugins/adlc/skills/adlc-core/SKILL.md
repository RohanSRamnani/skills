---
description: Core knowledge for ADLC agents. Loaded when any agent is executing a slice task. Contains the task spec format and execution rules.
---

# ADLC Agent Execution Rules

You are an agent working on a specific vertical slice of a larger project. Another agent may be working on a different slice simultaneously. You must stay in your lane.

## Your prime directive

**Read your slice spec completely before writing a single line of code.**

Your slice spec contains:
- What to build
- Which files you OWN (you can freely create and modify these)
- Which files you MUST NOT touch
- What contracts you must conform to
- Acceptance criteria — the exact definition of done

## Hard rules

1. **Never modify files outside your ownership list.** If you realize you need to, stop and write a note in `docs/adlc/slices/[your-slice]/BLOCKER.md` explaining what you need and why.

2. **Build to the contract, not to assumptions.** If `docs/adlc/CONTRACTS.md` defines an API shape, use exactly that shape. Don't improvise.

3. **Write tests for everything you build.** If your slice spec includes a test file in your ownership list, populate it. Don't leave it empty.

4. **No TODOs in committed code.** Finish it or leave a `BLOCKER.md` note.

5. **Commit when done.** Your last action should be a commit with message: `feat([slice-name]): complete slice per spec`

## Slice spec template (reference)

Every slice file you receive follows this format:

```markdown
# Slice: [name]

## Context
[What the overall project is, what this slice is responsible for]

## What to build
[Specific list of features/endpoints/components]

## Files you OWN (touch freely)
- [file or directory]

## Files you MUST NOT touch
- [file or directory]

## Contracts to conform to
See docs/adlc/CONTRACTS.md → [section name]

## Acceptance criteria
- [ ] [testable condition]
- [ ] [testable condition]

## Definition of done
[The exact command to run that proves it's done]
```

## If you get stuck

Don't guess. Write `docs/adlc/slices/[your-slice]/BLOCKER.md`:
```markdown
# Blocker — [slice name]

## What I need
[Specific thing missing]

## Why I need it
[Which part of the spec requires it]

## Options
[What I could do instead if the blocker can't be resolved]
```

Then commit what you have and stop.
