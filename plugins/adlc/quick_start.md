# ADLC Quick Start

## Install (one time, global)

```bash
/plugin marketplace add [your-github-username]/adlc-plugin
/plugin install adlc@adlc-plugin
```

---

## First time on any machine — install gtr

gtr auto-copies your `.env` files and runs `just install` in every new worktree.

```
/worktrees:setup-gtr
```

---

## Starting a brand new project

```
/foundations:setup      → wires up CLAUDE.md, git hooks, Linear (optional)
/adlc:refine           → interview: what are we building?
/adlc:plan             → generates slices, contracts, file ownership
/adlc:breakdown        → review each slice one at a time
/adlc:execute          → launch agents in parallel worktrees via gtr
/adlc:pr               → review completed work, merge what's good
/birdseye:analyze      → analyse session transcripts, improve next cycle
```

---

## Quick one-off task

```
/adlc:quick add a loading spinner to the dashboard
```

---

## Full command reference

| Command | What it does |
|---------|-------------|
| `/adlc:refine` | Conversational interview → `PROJECT.md` |
| `/adlc:plan` | Generate slices, contracts, ownership → `PLAN.md` |
| `/adlc:breakdown` | Review each slice spec before launching |
| `/adlc:execute` | Launch agents in parallel worktrees via gtr |
| `/adlc:pr` | Review diffs, merge approved slices |
| `/adlc:quick [task]` | Lightweight single task, no full planning |
| `/foundations:setup` | One-time project setup |
| `/foundations:qa-review` | Pre-ship QA check |
| `/foundations:ci-cd-review` | CI/CD audit or generation |
| `/worktrees:setup-gtr` | Install + configure gtr (one time per machine) |
| `/worktrees:worktrees` | Worktree dashboard — status, create, remove, clean |
| `/birdseye:analyze` | Analyse JSONL session transcripts for improvements |

---

## Project file structure

```
your-project/
├── CLAUDE.md
├── .gtrconfig
├── docs/adlc/
│   ├── PROJECT.md
│   ├── PLAN.md
│   ├── CONTRACTS.md
│   ├── slices/
│   └── birdseye/
~/worktrees/         ← all worktrees managed by gtr
```
