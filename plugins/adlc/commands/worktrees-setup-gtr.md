---
description: Install and configure gtr (git-worktree-runner by CodeRabbitAI) — a worktree management tool that handles .env copying, dependency setup, and AI tool defaults automatically.
disable-model-invocation: false
---

# /worktrees:setup-gtr

Install and configure `gtr` — the worktree management tool that powers the ADLC execute workflow.

## What gtr does for you

- **Auto-copies `.env` and config files** to every new worktree (so agents have secrets/settings without you manually copying them)
- **Runs `just install` post-create** (sets up dependencies in every worktree automatically)
- **Sets Claude as the default AI tool** for worktree sessions
- **Centralizes all worktrees** in a single clean directory

---

## Step 1 — Install gtr

Clone and install:

```bash
cd /tmp
git clone https://github.com/coderabbitai/git-worktree-runner.git
```

Then tell the user:

"I've cloned gtr to `/tmp/git-worktree-runner`.

Please run the install script (requires sudo):
```
cd /tmp/git-worktree-runner && ./install.sh
```

Let me know when it's done and I'll verify the installation."

---

## Step 2 — Verify

After user confirms installation:

```bash
git gtr --version
```

If it returns a version number, proceed. If not, troubleshoot:
- Check if `/usr/local/bin/git-gtr` exists
- Check `$PATH` includes `/usr/local/bin`

---

## Step 3 — Configure global defaults

Run these commands to set up gtr globally:

```bash
# Where all worktrees live
git gtr config set gtr.worktrees.dir "$HOME/worktrees" --global

# Files to copy into every new worktree (secrets + local config)
git gtr config add gtr.copy.include ".env" --global
git gtr config add gtr.copy.include ".env.local" --global
git gtr config add gtr.copy.include "*.local.md" --global
git gtr config add gtr.copy.include ".claude/*.local.md" --global

# Post-create hook: install dependencies automatically
git gtr config set gtr.hook.postCreate "just install" --global

# Default editor
git gtr config set gtr.editor.default code --global

# Default AI tool
git gtr config set gtr.ai.default claude --global
```

---

## Step 4 — Configure this repository

Create `.gtrconfig` in the project root for repo-specific settings:

```toml
[worktrees]
dir = ../worktrees

[copy]
include = .env
include = .env.local
include = *.local.md
include = .claude/*.local.md

[hook]
postCreate = just install

[editor]
default = code

[ai]
default = claude
```

Write this file. Then add it to the project `.gitignore` if it contains sensitive paths, or commit it if it's safe to share.

---

## Step 5 — Verify everything

```bash
git gtr config list
git gtr doctor
```

Output should confirm:
- Worktree directory: `~/worktrees/` (global) or `../worktrees` (repo)
- Copy files: `.env`, `.env.local`, `*.local.md`, `.claude/*.local.md`
- Post-create hook: `just install`
- Editor: `code`
- AI tool: `claude`

---

## After setup

gtr is now wired into `/adlc:execute`. When agents launch in worktrees, gtr will:
1. Create the worktree at the configured directory
2. Copy all your `.env` and local config files automatically
3. Run `just install` to set up dependencies
4. Set the worktree ready for Claude

Run `/worktrees:worktrees` to manage active worktrees.
