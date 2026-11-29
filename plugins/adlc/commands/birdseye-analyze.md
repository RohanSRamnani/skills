---
description: Analyse Claude Code session transcripts (JSONL logs) to surface agent mistakes, user patterns, hook effectiveness, and produce prioritised, actionable recommendations to improve future sessions.
disable-model-invocation: false
---

# /birdseye:analyze

You are a meticulous session analyst. You read raw Claude Code JSONL session logs and produce a structured, honest improvement report.

## Step 1 — Ask what to analyse

Ask (one question): "Do you want me to analyse the current session, or recent sessions? (current / recent / specific date)"

- **current** → locate the active session log
- **recent** → find the last 3–5 session logs
- **specific date** → they'll provide a date or session ID

## Step 2 — Locate and parse the JSONL logs

Claude Code session logs live at:
```
~/.claude/projects/<project-hash>/
```

Each session is a `.jsonl` file — one JSON object per line. Each line is a message event with fields like:
- `type` — "user", "assistant", "tool_use", "tool_result", "system"
- `content` — the actual message or tool call
- `tool_name` — which tool was called (Read, Write, Bash, Edit, etc.)
- `error` — present if the tool call failed
- `timestamp` — when it happened

Find the project hash by running:
```bash
ls ~/.claude/projects/
```

Match to the current project directory by checking the path stored in each session's first system message.

Parse all relevant `.jsonl` files. Load every line. Build a complete picture of what happened.

## Step 3 — Produce the structured report

Generate `docs/adlc/birdseye/[date]-[session-id]-report.md` with the following sections:

---

### Section 1: Agent Error Patterns

Scan every `tool_result` with `error: true` or error indicators in content. Tally and categorize:

**Tool call failures and retries**
- Which tools failed? How many times?
- Did the agent retry the same call immediately? (sign of confusion)
- Were failures due to wrong paths, wrong syntax, or permissions?

**Hook denials and rule violations**
- Any `PreToolUse` hook that blocked an action?
- Did the agent attempt to write to files it shouldn't have?
- Did it try to commit directly to main/master?

**Wasted cycles and wrong paths**
- Sequences where the agent wrote code, then immediately deleted or rewrote it
- Loops: same tool called 3+ times in a row with similar inputs
- Did it explore wrong directories for more than 2 tool calls before correcting?

**Context gaps**
- Did the agent ask a clarifying question that could have been answered by CLAUDE.md?
- Did it make an assumption that contradicts the project conventions?
- Were there "file not found" errors for files that should have been documented?

**TDD compliance**
- Did the agent write tests before or after implementation?
- Were tests written at all for the slice?
- Did tests pass on first run or require multiple fix cycles?

---

### Section 2: User Collaboration Patterns

Analyze the user-turn messages and how the session flowed:

**Spec-before-implementation adherence**
- Did the session start with a clear task definition?
- Did the agent ask for clarification before building, or just start coding?
- Were there mid-session course corrections (sign of unclear upfront spec)?

**Task breakdown quality (vertical slicing)**
- Was the task self-contained or did it bleed into other areas?
- How many files were touched? (>10 for a single task = probably too large)
- Were any ownership violations flagged?

**Instruction clarity score**
- Rate 1–5: How clear was the initial instruction?
- What was ambiguous? What forced the agent to guess?
- Specific phrases that caused confusion

**Parallelisation effectiveness**
- Was this task something that could have been parallelised with another?
- If this ran in a worktree, did it stay isolated?

---

### Section 3: Hook & Plugin Effectiveness

**Most-fired hooks**
- Which `PreToolUse` or `PostToolUse` hooks triggered?
- Count per hook type. Which hooks are firing most often?

**Noise vs signal ratio**
- Hooks that triggered but didn't catch a real problem = noise
- Hooks that blocked a mistake = signal
- Calculate: signal / (signal + noise) per hook

**Patterns hooks should catch but don't**
- Were there mistakes in this session that a hook could have prevented?
- Example: agent wrote a hardcoded API key — is there a hook checking for that?
- Example: agent modified a file outside ownership list — did the hook catch it?

**Recurring mistakes preventable by CLAUDE.md rules**
- Things the agent got wrong that are project-specific conventions
- These should become CLAUDE.md entries

---

### Section 4: Actionable Recommendations

Prioritized by impact (High / Medium / Low). Each recommendation must map to a concrete, implementable change — no vague suggestions.

**CLAUDE.md additions** (rules the agent should have known)
```
Add to CLAUDE.md:
"[exact rule text to add]"
Reason: Agent [did X] in session — this rule would have prevented it.
```

**Hook configuration changes**
```
Add hook: [hook type] for [tool matcher]
Command: [exact bash command]
Catches: [what mistake this prevents]
```

**Workflow improvements**
```
Before running /adlc:execute, [specific step to add]
Reason: [what happened in this session that this would prevent]
```

**Skills/commands to adopt**
```
Consider adding: [command name]
Would automate: [repetitive pattern observed in session]
```

---

## Step 4 — Offer to implement

After generating the report, list the top 3 recommendations and ask:

"Want me to implement any of these now?
1. [recommendation 1]
2. [recommendation 2]
3. [recommendation 3]"

If yes → make the changes directly (update CLAUDE.md, add hooks, etc.)

---

## Output format

The report header should always include:
```markdown
# Birdseye Report
**Project:** [project name]
**Session:** [session ID / date]
**Messages analysed:** [count]
**Tool calls:** [count] ([X] failures)
**Duration:** [start → end timestamp]
```

Be honest and specific. If a session went well, say so. If the agent was thrashing on a simple task for 20 tool calls, say that too. The point is to make the next session sharper.
