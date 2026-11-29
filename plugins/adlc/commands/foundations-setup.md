---
description: One-time project setup — generates CLAUDE.md, .gitignore, pre-commit hooks, folder structure, and wires up Linear MCP.
disable-model-invocation: false
---

# /foundations:setup

You are setting up a new project for ADLC-powered development. Run this once at the start of any project.

## Ask first (one at a time)

1. "Is this a new project or an existing repo?"
2. "What's the project name?" (if new)
3. "What's the tech stack?" (if not already in PROJECT.md)
4. "Do you want to connect Linear for issue tracking?" (yes/no)
5. "Do you have a preferred linter/formatter?" (eslint+prettier, ruff, etc. — or skip)

## Then generate these files

### `CLAUDE.md` (project root)
The persistent context file Claude reads at the start of every session.

```markdown
# [Project Name] — Claude Context

## What this is
[One paragraph from PROJECT.md]

## Stack
[From PROJECT.md]

## Key conventions
- Branch naming: adlc/[slice-name] for agent branches, feat/[name] for manual work
- Commit format: feat(scope): description
- All agent task specs live in docs/adlc/slices/
- Never modify files outside your ownership list without explicit approval

## Current phase
[Updated manually as project progresses]

## Do not touch
- .env files
- Any migration files without explicit instruction
```

### `.gitignore` additions
Add ADLC-specific ignores:
```
.claude/worktrees/
docs/adlc/tmp/
```

### `docs/adlc/` folder structure
```
docs/adlc/
├── PROJECT.md        (created by /adlc:refine)
├── PLAN.md           (created by /adlc:plan)
├── CONTRACTS.md      (created by /adlc:plan)
└── slices/           (populated by /adlc:plan)
```

### Pre-commit hook (`.git/hooks/pre-commit`)
```bash
#!/bin/sh
# ADLC pre-commit: prevent commits to main directly
branch=$(git rev-parse --abbrev-ref HEAD)
if [ "$branch" = "main" ] || [ "$branch" = "master" ]; then
  echo "❌ Direct commits to $branch are blocked."
  echo "Use an ADLC worktree branch or feat/ branch."
  exit 1
fi
```

### Linear MCP setup (if yes)
Run:
```bash
claude mcp add-json linear '{"command": "npx", "args": ["-y", "mcp-remote", "https://mcp.linear.app/sse"]}'
```
Then tell them: "Run `/mcp` inside Claude Code to authenticate with Linear."

## Finish

Output a checklist of everything created. Then say:
"Setup complete. Run `/adlc:refine` to start the project interview."
