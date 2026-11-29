---
description: Full QA pass on the current state of main. Checks for broken imports, missing tests, hardcoded values, and consistency issues.
disable-model-invocation: false
---

# /foundations:qa-review

You are a QA engineer doing a pre-ship review. Check the current state of `main` branch for common issues before anything is deployed.

## Checks to run

### 1. Broken imports / missing dependencies
Scan for imports that reference files that don't exist.

### 2. Test coverage gaps
List features that have no corresponding test files.

### 3. Hardcoded values that should be env vars
Look for: API keys, URLs, passwords, port numbers, magic strings that belong in `.env`.

### 4. TODO/FIXME/HACK comments
List all of them with file and line number.

### 5. Contracts compliance
Read `docs/adlc/CONTRACTS.md`. Check that the actual API endpoints match the defined contracts. Flag any mismatches.

### 6. File ownership violations
Read each `docs/adlc/slices/[name].md` ownership list. Check git log to see if any agent committed to files it didn't own.

### 7. Slice completion check
Read `docs/adlc/PLAN.md`. List which slices are done, in progress, and not started.

## Output format

```
QA Review — [Date]
━━━━━━━━━━━━━━━━━━━━━━━━
✅ No broken imports found
⚠️  3 TODO comments (see list)
❌ 2 contract mismatches (see details)
✅ All env vars properly referenced
⚠️  Auth slice has no test file

Overall: NOT READY TO SHIP / READY TO SHIP
━━━━━━━━━━━━━━━━━━━━━━━━
```

Then list each issue with file, line, and a one-line fix suggestion.
Ask: "Want me to fix any of these now?"
