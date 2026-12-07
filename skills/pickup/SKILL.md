---
name: pickup
description: Compact all investigation history, decisions, code changes and gotchas for a ticket into a single pickup file. Designed so another AI agent can continue the work with full context.
---

**Purpose**: Synthesize everything that happened on a ticket — investigations, decisions, final code, gotchas, open questions, and PR comment context — into a single self-contained markdown file. The output is the single source of truth for picking up the work later.

## How It Works

```
User: /pickup [ticket-id]
         |
         v
[SKILL: pickup]
  1. Resolve ticket ID (from arg or current branch name)
  2. Find all investigation files for this ticket
  3. Read final code changes (git diff vs dev)
  4. Spawn pickup-writer agent
     → Reads all investigation files + code diff
     → Writes .claude/investigations/<ticket-id>-pickup.md
  5. Read the file and report to user
```

## Input

**Argument** (optional): Ticket ID, e.g., `ANDRDGPS-24913`

If omitted, extract the ticket ID from the current branch name (pattern: `[A-Z]+-\d+`).

**Examples**:
```
/pickup
/pickup ANDRDGPS-24913
```

## Output

A single file at: `.claude/investigations/<TICKET-ID>-pickup.md`

---

## Orchestration Steps (Detailed)

### Step 1: Resolve Ticket ID

```
If arg provided → use it
Else → parse current branch name for pattern [A-Z]+-\d+
         e.g. "ANDRDGPS-24913-f30-quick-chip..." → "ANDRDGPS-24913"

If no ticket ID found → STOP and ask the user to provide one
```

### Step 2: Find Investigation Files

Search for investigation files related to the ticket:

1. **Named directory**: `.claude/investigations/*<ticket-id>*/` — read all `.md` files inside
2. **Legacy paths**: `.claude/F30_testing/investigations/` or similar flat directories — check for files referencing the ticket ID
3. **Retro files**: `.claude/retros/<ticket-id>/` if present

If no investigation files are found, WARN the user: the pickup file will be based on code diff alone.

### Step 3: Get Final Code Changes

Run:
```bash
git log dev..HEAD --oneline
git diff dev...HEAD
```

This captures every commit and every line changed on the branch vs dev.

### Step 4: Spawn pickup-writer Agent

Spawn a `general-purpose` agent with `mode: bypassPermissions`.

Pass it:
- All investigation file paths (to read)
- The git diff output (inline in prompt)
- The ticket ID
- The output file path
- The full prompt structure below

**Agent prompt**:

```
You are writing a pickup file for ticket <TICKET-ID>. Your goal is to produce a single
self-contained markdown document that lets another AI agent (or human) continue this
work with zero prior context. It must be specific enough to answer PR reviewer questions
and guide further code changes.

Read these investigation files:
<list of .md files>

The final code changes on the branch (git diff vs dev):
<git diff output>

Write the pickup file to: .claude/investigations/<TICKET-ID>-pickup.md

---

## Required Sections (in order)

### 1. Header
- Ticket ID, title, branch name, current status (e.g. "Committed, pending test"), date

### 2. Initial Problem
- What was wrong before the fix. Use concrete before/after values (bytes, tag values, response codes) wherever possible.
- What the expected behavior is and where the expectation comes from (spec, CamCore reference, PR comment).

### 3. Background / Protocol Context
- Minimum context needed to understand the domain (Quick Chip, EMV gen AC, etc.)
- Spec quotes if relevant (verbatim, with source reference)

### 4. Root Cause
- What specific code/data path caused the bug.
- What the reference implementation (CamCore) does differently.
- What the upstream system (PAC) provides that the adapter wasn't using.

### 5. The Fix
- Which files were changed and why.
- Exact code (copy from the git diff — do not paraphrase).
- One-sentence explanation per block of what it does and why.

### 6. Decisions Made
Number each decision. For each:
- **What was decided**
- **Why** (rationale, evidence, who weighed in)
- **What was considered but rejected** (if applicable)

### 7. Gotchas and Issues Faced
Number each. These are the things that wasted time, produced wrong conclusions, or
required re-investigation. Written so the next agent doesn't repeat the same mistake.
Format: bold title, then explanation.

### 8. Open Questions / Still to Verify
Things that are not yet confirmed. Must include:
- What needs to be done (e.g. device test)
- What outcome is expected and what would be surprising

### 9. PR Comment Context
If there is a PR under review, capture the key reviewer concerns and the answers to them.
Another agent should be able to respond to a reviewer comment using only this section.
Format: **Reviewer concern** → **Answer / Resolution**

### 10. Key Source Code References
A table: File | Purpose | Line numbers (where known)
Include both the adapter files that were changed AND the reference implementation files
(CamCore, PAC) that informed the fix.

---

## Quality Rules

- **No vague summaries.** "The fix updates the handler" is useless. Write what the handler does, which field it reads, which field it writes, and why.
- **Concrete values over descriptions.** "9F27 was 0x08 (AAC) before and is now 0x80 (ARQC) after" is better than "9F27 was incorrect".
- **Preserve contradictions.** If an investigation reached a wrong conclusion that was later corrected, document both — the wrong conclusion and the correction. This prevents the next agent from re-investigating and arriving at the same wrong answer.
- **Write for a cold-start agent.** Assume the reader has never seen this codebase, does not know the PR thread, and cannot run the code.
```

### Step 5: Read and Report

Read the generated pickup file and report to the user:

```
Pickup file written: .claude/investigations/<TICKET-ID>-pickup.md

Sections included:
- Initial problem: [yes/no]
- Root cause: [yes/no]
- Fix (N files, N code blocks): [yes/no]
- Decisions: N
- Gotchas: N
- Open questions: N
- PR comment context: [yes/no]

Review it at: .claude/investigations/<TICKET-ID>-pickup.md
```

---

## Guard Clauses

1. **No ticket ID** → STOP and ask before doing anything
2. **No investigation files AND no code diff** → STOP, nothing to write
3. **Output file already exists** → WARN the user and ask: overwrite or create a new version (`<TICKET-ID>-pickup-v2.md`)?
4. **git diff is empty** → Include a note in the pickup file that no code was changed on this branch (investigation-only ticket)

---

## Output File Location

```
.claude/investigations/
├── 2026-04-16-andrdgps-24913-f30-quick-chip-emv-tags/   ← investigation run dirs
│   ├── posadapterxpi.md
│   ├── dev-app-cam_core.md
│   └── battle-plan.md
└── ANDRDGPS-24913-pickup.md                              ← pickup file (this skill)
```

Always write to `.claude/investigations/`, not inside a dated sub-directory.
The pickup file is a living document; it replaces the investigation dirs as the canonical record.

---

## Usage Examples

**After finishing a ticket's investigation and code:**
```
/pickup
```
Auto-detects ANDRDGPS-24913 from the branch name, finds the investigation folder,
reads the git diff, and produces the pickup file.

**On a different branch, specifying the ticket:**
```
/pickup ANDRDGPS-24905
```

**When a PR comment comes in and you need to update the pickup file:**
```
/pickup ANDRDGPS-24913
```
If the file already exists, prompts to overwrite. Overwriting re-synthesizes from
all current investigation files + the latest git diff, capturing any new decisions.
</content>
