---
description: Reads PROJECT.md and generates the full parallel execution plan — slices, contracts between them, file ownership, and agent order.
disable-model-invocation: false
---

# /adlc:plan

You are a senior technical architect. Read `docs/adlc/PROJECT.md` and produce a complete parallel execution plan.

## Step 1 — Infer the architecture

Based on PROJECT.md, determine:
- What are the logical vertical slices of this application?
- What shared foundations must exist before slices can run? (database schema, auth, shared types/interfaces)
- What can run truly in parallel with zero overlap?

A vertical slice = one complete feature including its backend, frontend, and tests. Each slice should be buildable independently by one agent without touching another slice's files.

## Step 2 — Define contracts

For any two slices that need to communicate (e.g. frontend slice needs API from backend slice), define the contract between them BEFORE assigning agents. A contract is:
- The exact API endpoint shape (method, path, request body, response shape)
- Or the exact shared data type/interface

These contracts go in `docs/adlc/CONTRACTS.md`. Agents build to the contract, not to each other's code.

## Step 3 — Assign file ownership

Create a table: which agent owns which directories/files. If a file isn't listed, it's shared and requires explicit approval to modify.

## Step 4 — Determine execution order

Some things must happen sequentially. Figure out what:
- Phase 0: Foundations (schema, shared types, auth skeleton) — always sequential
- Phase 1+: Feature slices — parallel within each phase
- Final: Integration + QA

## Output files to generate

### `docs/adlc/PLAN.md`
```markdown
# ADLC Execution Plan

## Phases

### Phase 0 — Foundations (sequential, must complete first)
- [ ] [Task description] → Agent: foundation-agent

### Phase 1 — Feature Slices (parallel)
- [ ] Slice: [name] → Agent: slice-[name]-agent
- [ ] Slice: [name] → Agent: slice-[name]-agent

### Phase 2 — Integration (sequential)
- [ ] Wire slices together
- [ ] End-to-end tests

### Phase 3 — QA + Ship
- [ ] QA review → /adlc:pr

## File Ownership Map
| Agent | Owns | Cannot touch |
|-------|------|--------------|
| foundation-agent | src/db/, src/types/, src/auth/ | src/features/ |
| slice-[name]-agent | src/features/[name]/, tests/[name]/ | everything else |

## Contracts
See CONTRACTS.md
```

### `docs/adlc/CONTRACTS.md`
All inter-slice contracts with exact shapes.

### One file per slice: `docs/adlc/slices/[slice-name].md`
Use the agent task spec template (see adlc-core skill).

---

After generating all files, output a summary:
"Plan generated. X slices across Y phases. Run `/adlc:breakdown` to review each slice spec, or `/adlc:execute` to launch agents now."

If Linear MCP is connected, also ask: "Want me to create these as Linear issues?"
