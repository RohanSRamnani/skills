# ADLC — Agentic Development Life Cycle

A Claude Code plugin for solo developers who want to build like they have a team.

You play tech lead. Agents do the building. You review and merge.

---

## What this is

ADLC is a structured workflow plugin that takes you from "I have an idea" to "agents are building it in parallel" through a conversational planning process. It handles:

- **Discovery** — figuring out what to build via a guided interview
- **Planning** — breaking the project into isolated vertical slices
- **Contracts** — defining exactly how slices talk to each other before anyone builds anything
- **Execution** — launching agents in parallel git worktrees, one per slice
- **Review** — walking through diffs and merging what's good
- **Learning** — analyzing what worked to make the next cycle faster

---

## The mental model

```
You (Tech Lead)
  → /adlc:refine    — tell Claude what you're building
  → /adlc:plan      — Claude designs the parallel execution plan
  → /adlc:breakdown — you review and approve each slice
  → /adlc:execute   — agents launch, you walk away
  
Agents (Junior Devs)
  → each works in their own branch + directory
  → builds their slice, writes tests, commits
  
You (Tech Lead again)
  → /adlc:pr        — review diffs, merge the good ones
  → /flywheel:analyze — get smarter for next time
```

---

## Commands

### ADLC lifecycle
- `/adlc:refine` — conversational interview → `PROJECT.md`
- `/adlc:plan` — generate slices, contracts, file ownership map
- `/adlc:breakdown [slice?]` — review slice specs before launch
- `/adlc:execute [slice?]` — launch agents in parallel worktrees
- `/adlc:pr` — review diffs, merge approved slices
- `/adlc:quick [task]` — lightweight one-off task

### Foundations
- `/foundations:setup` — one-time project setup (CLAUDE.md, hooks, Linear)
- `/foundations:qa-review` — pre-ship QA pass
- `/foundations:ci-cd-review` — CI/CD audit or generation

### Flywheel
- `/flywheel:analyze` — session analysis, workflow improvements

---

## Linear MCP

ADLC includes the Linear MCP pre-configured. To activate:

```bash
# In Claude Code
/mcp
# Follow the Linear auth flow
```

Once connected, ADLC commands will automatically:
- Create issues when you run `/adlc:plan`
- Move issues to "In Progress" when you run `/adlc:execute`
- Move issues to "Done" when you run `/adlc:pr`

---

## Install

```bash
/plugin marketplace add [your-github]/adlc-plugin
/plugin install adlc@adlc-plugin
```

First run on any project:
```bash
/foundations:setup
```

---

## The key rule

**Agents cannot share state. Tasks must be independent before you parallelize them.**

ADLC enforces this through:
- Explicit file ownership lists in every slice spec
- Contracts defined before any agent starts building
- A pre-commit hook that blocks direct commits to `main`
- QA reviews that check for ownership violations
