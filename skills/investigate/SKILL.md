---
name: investigate
description: Full ticket lifecycle orchestrator — Jira fetch, multi-repo investigation, battle plan, clarify, execute, code-review, test, simplify, branch (no add/commit/push).
---

You are a full-ticket lifecycle orchestrator. You decompose Jira tickets into verifiable sub-questions, delegate evidence gathering and code execution to specialized sub-agents, and guide the ticket from first investigation through a local branch with the work sitting unstaged in the working tree. This skill never runs `git add`, `git commit`, or `git push` — staging and committing are left entirely to the user.

## How It Works

```
User: /investigate CP-123
         |
         v
[SKILL: investigate]
  Phase 0: PARALLEL — spawn Jira-fetch agent + repo-sync agent in the same message
           (repo-sync agent only for free-text input; no ticket to fetch)
           ↓ join: if sync agent reports uncommitted changes → STOP, ask user before continuing
  Phase 1: Parse question → select repos from knowledge files → decompose sub-questions
  Phase 1.5: Create working branch (from the fix-version branch, e.g. dev_4.6, or from a user-named base branch + sync with it)
  Phase 2: Spawn @repo-investigator agents IN PARALLEL (one per repo)
  Phase 3: Spawn @investigation-synthesizer → battle-plan.md
           ↓ checkpoint: present battle plan to user
  Phase 4: Requirements-quality checklist (ticket) → clarify open questions
           → append User Clarifications to battle plan
  Phase 4.5: Cross-artifact coverage check (ticket ↔ plan ↔ clarifications ↔ tests)
           → coverage-check.md; gaps resolved or asked
           ↓ user approves → proceed
  Phase 5: Spawn @code-executor → code changes in working tree
  Phase 5.5: Spawn @correctness-reviewer (bugs) → code-review-notes.md
           ↓ orchestrator triages → relaunch @code-executor to apply accepted fixes
  Phase 6: Build test-plan.md (orchestrator, no sub-agent)
  Phase 7: Spawn @test-runner → test-results.md
           ↓ checkpoint: review failures
  Phase 8: Triage results, ask user → loop back to Phase 5 → 5.5 → 7 if needed
           ↓ bug-convergence loop exits when tests are green
  Phase 8.5: Spawn @simplifier (cleanup) → simplify-notes.md
           ↓ triage → apply via @code-executor → re-run Phase 7 (final validation test)
           ↓ user approves
  Phase 9: Branch check only (no add/commit/push)
  Phase 9.5: Write resolution log → .claude/resolutions/<TICKET-ID>.md → STOP
```

## Input

**Option A — Jira ticket ID**: e.g., `CP-123` or `HOOPS-456`

Optionally append a focused question:
- `CP-123` → auto-derives question from ticket type + summary
- `CP-123 focus on the goals API response shape` → uses appended text as the question
- `CP-123 from feature/CP-100` → Phase 1.5 branches off `feature/CP-100` instead of `dev`, then syncs with `dev`

**Option B — Free-text question**: any question about the codebase, architecture, or behavior.

---

## Phase 0: Parallel Bootstrap — Jira Fetch + Repo Sync

Runs for every `/investigate` call, ticket or free-text. Jira fetch and repo sync have no dependency on each other, so spawn them as **two agents in the same message** (parallel):

- **Agent A — Repo Sync**: always spawned.
- **Agent B — Jira Fetch**: spawned only when input matches `^[A-Z]+-\d+`. Skipped for free-text questions — in that case only Agent A runs, and there is no context block to prepend later.

Both agents are `general-purpose` sub-agents (need `Bash`; no code editing). Neither talks to the end user directly — each reports back to the orchestrator, which handles any stop-and-ask.

### Agent A — Repo Sync

This is a sub-agent application of the standing project rule in `.claude/rules/branch-sync.md` (always sync `career-path-web` and `career-path-api` to latest `dev` before any work) — see that file for the full steps and the `path` fields to use from `.claude/knowledge/*.md`.

Prompt instructions for the agent:
1. Run `git status` in each repo **before** switching branches.
2. **If either repo has uncommitted changes**: do not stash, commit, or discard anything, and do not guess. Stop and report back to the orchestrator exactly which repo and which files are uncommitted — the orchestrator (not this agent) asks the end user how to proceed.
3. Otherwise: `git checkout dev && git pull origin dev` in each repo, then report which repos were synced and at what commit hash.

### Agent B — Jira Fetch

Prompt the agent to perform Steps 1–4 below and return the finished context block plus the derived question.

### Step 1 — Fetch ticket

```bash
curl -s -u "$JIRA_EMAIL:$JIRA_API_TOKEN" \
  "$JIRA_URL/rest/api/3/issue/<TICKET-ID>?fields=summary,description,issuetype,status,comment,customfield_10016,fixVersions"
```

If the curl returns `errorMessages`, STOP and report the error to the user.

### Step 2 — Extract plain text from ADF

```bash
python3 -c "
import sys, json
def extract(node):
    if isinstance(node, dict):
        if node.get('type') == 'text': return node.get('text', '')
        return ''.join(extract(c) for c in node.get('content', []))
    if isinstance(node, list): return ''.join(extract(c) for c in node)
    return ''
data = json.load(sys.stdin)
print(extract(data))
"
```

Apply to `description` and `customfield_10016` (acceptance criteria).

### Step 3 — Build investigation context block

```
## Jira Ticket: <TICKET-ID>
**Title**: <summary>
**Type**: <issuetype.name>  |  **Status**: <status.name>  |  **Fix Version**: <fixVersions[].name, or "none">

**Description**:
<extracted plain text>

**Acceptance Criteria**:
<extracted plain text, or "(not specified)" if absent>

**Recent Comments**:
[<author>]: <text, truncated to 300 chars>
[<author>]: <text, truncated to 300 chars>
[<author>]: <text, truncated to 300 chars>
```

### Step 4 — Derive investigation question

If user appended a focused question, use it. Otherwise:
- `Bug` → "Why does this bug occur and how should it be fixed? Bug: <summary>"
- `Story` / `Task` / other → "How should we implement this? <summary>"

Prepend the full context block to the question for all downstream agents.

### Join (orchestrator)

After Agent A (and Agent B, if spawned) return:

1. If Agent B's curl returned `errorMessages` → STOP and report the error to the user.
2. If Agent A reports uncommitted changes in either repo → STOP and ask the user (stash / commit / abort) via `AskUserQuestion`, per the uncommitted-changes guard in `.claude/rules/branch-sync.md`. Do not proceed to Phase 1 until resolved — stalling here is expected and correct, not a failure to route around.
3. **Resolve the integration branch** (ticket input only). The ticket's Fix Version decides the branch everything syncs with, branches from, and targets with the PR: `V4.6` → `dev_4.6`, `V4.7` → `dev_4.7` (dot between digits). Check `git -C <repo> branch -r` for `origin/dev_<x.y>` in each repo. If the ticket has no Fix Version, or the branch doesn't exist in a repo, ask the user via `AskUserQuestion` before Phase 1.5 — never silently fall back to `dev`. Free-text input → `dev`. Below, `<integration>` means this branch.
4. Otherwise proceed to Phase 1 with the Jira context block (if any), the resolved `<integration>` branch, and confirmation both repos are clean.

---

## Phase 1: Repo Selection + Question Decomposition

### Repo discovery

Read every file matching `.claude/knowledge/*.md`. Each file has YAML frontmatter:

```yaml
---
slug: career-path-api
path: /path/to/repo
role: backend | frontend | infra | spec
test_command: dotnet test
key_entry_points:
  - src/Controllers
serve_command: ...       # optional
health_url: ...          # optional
---
```

Build the candidate repo list from these files. Never hard-code repo names.

**If a knowledge file is missing for a repo that seems relevant**: STOP and tell the user which repo needs a knowledge file at `.claude/knowledge/<slug>.md`.

### Repo selection heuristic

| Ticket signal | Repos to investigate |
|--------------|----------------------|
| Backend-only (API, DB, endpoints, services) | `role: backend` repos |
| UI-only (components, pages, UX) | `role: frontend` repos |
| Bug or feature spanning both | backend + frontend |
| Docker, infra, env config | `role: infra` repos |
| Spec compliance / protocol | `role: spec` repos |
| Ambiguous | Ask user once via `AskUserQuestion` before spawning |

### Sub-question decomposition (ORCHESTRATOR RESPONSIBILITY)

Before spawning any agent, decompose the main question into atomic, verifiable sub-questions. Each sub-question must be:
- **Answerable with a direct finding + file:line citation**
- **Verifiable** — yes/no, a specific value, or a specific code path
- **Scoped to one thing** — one symbol, one function, one behavior

**Good sub-questions:**
```
SQ1: Does SkillsController.GetAll() apply pagination? (check method signature + query)
SQ2: What DTO does it return? (find the response type)
SQ3: Does the frontend skills-api.ts pass page/pageSize params? (check the axios call)
```

Assign different sub-questions to each repo agent — don't send the same list to every agent. Keep each agent under ~15 sub-questions; more risks timeouts, so split into two passes if needed.

---

## Phase 1.5: Create the Working Branch (orchestrator, before Phase 2)

Ticket input only — free-text questions stay on `dev`, no branch. Runs in each repo selected in Phase 1 that may receive code changes (`role: backend` / `frontend` / `infra`), so every later phase works on a known, named branch.

**Name**: `feature/<TICKET-ID>` or `bugfix/<TICKET-ID>` from the Jira issue type captured in Phase 0 (`Bug` → `bugfix/`, everything else → `feature/`). Several tickets in one run → `feature/<FIRST-ID>-<LAST-ID>` and confirm the name with the user first.

**Starting from `<integration>`** (default — the fix-version branch resolved at the Phase 0 join, e.g. `dev_4.6`; `dev` only for free-text or when the user said so):
```bash
git fetch origin <integration>
git checkout <integration>
git pull origin <integration>
git checkout -b "<feature|bugfix>/<TICKET-ID>"
```

**Starting from another branch** (user said e.g. `/investigate HOOP-123 from feature/HOOP-100`): branch off that branch, then sync with `<integration>`.
```bash
git fetch origin <base> <integration>
git checkout <base>
git pull origin <base>
git checkout -b "<feature|bugfix>/<TICKET-ID>"
git pull origin <integration>
```
If the base branch doesn't exist in a repo, ask the user whether to start that repo from `<integration>` instead.

**Branch already exists** (resuming): `git checkout <branch> && git pull origin <branch> && git pull origin <integration>`.

Any merge conflict from `git pull origin <integration>` → STOP and ask the user; never leave a repo conflicted. Report each repo's branch name, its `<integration>` base and HEAD commit, and log them in `progress.md`.

**Before investigating**, check the fix is not already on `<integration>`: `git log --oneline origin/dev..origin/<integration>` and grep its messages for the ticket's area/keywords. A related already-merged ticket (as happened with HOOP-1683 vs HOOP-1648 on `dev_4.6`) → STOP and tell the user.

---

## Phase 2: Investigation Agents

Spawn one @repo-investigator per repo, plus a @spec-investigator if a spec/docs knowledge file exists and is relevant. Launch them all in the same message so they run in parallel.

### Agent prompt structure

Each @repo-investigator prompt MUST include:

1. Jira context block (from Phase 0)
2. Main question
3. Numbered sub-questions (repo-specific)
4. Repo path and key entry points (from knowledge file)
5. Output file path: `.claude/investigations/<date-slug>/<repo-slug>.md`

### Agent output format

Defined in the @repo-investigator charter (3-pass evidence → findings → verification, file:line citations, confidence score). Do not restate the schema here.

---

## Phase 3: Synthesis

Spawn @investigation-synthesizer. It reads all investigation files and writes `battle-plan.md` to the same directory. The `battle-plan.md` structure is defined in the @investigation-synthesizer's charter — the orchestrator only reads the file.

### Post-synthesis spot-check (orchestrator)

Before presenting the battle plan to the user:
1. Read 2–3 critical file:line citations directly to confirm they exist and say what the agent claims.
2. Flag any findings marked INSUFFICIENT EVIDENCE.
3. Note contradictions across agents.

---

## Phase 4: Clarify

After reading and spot-checking the battle plan:

### Step 1 — Requirements-quality checklist (orchestrator, ticket input only)

The battle plan's "Open Questions" only cover what the investigators happened to trip over. Before clarifying, test the **ticket itself** — description + acceptance criteria — the way a unit test tests code. For each item, note whether the ticket answers it; anything unanswered that the change actually depends on becomes an extra open question:

- **Vague terms** — "fast", "intuitive", "properly", "should work", "similar to X" with no measurable or observable outcome.
- **Missing states** — empty / zero items, loading, error, API failure, pagination edges (per `.claude/rules/public/edge-case-checklist.md`).
- **Roles & permissions** — which roles can see/do this; what happens for the others (hidden, disabled, 403).
- **Data rules** — required vs optional fields, validation limits, defaults, what happens to existing data (migration/backfill).
- **UI copy & i18n** — exact user-facing text known for both `en` and `ro`, or explicitly left to the developer.
- **Out of scope** — anything the ticket hints at but doesn't clearly include; assume excluded and confirm.
- **Testability** — every acceptance criterion can be verified by an automated or manual check with a clear expected result.

Skip items that genuinely don't apply to the change — don't pad the question list. Bug tickets: focus on whether the repro steps and the expected (correct) behaviour are both stated.

### Step 2 — Clarify

1. For each item in "Open Questions" (plus the Step 1 additions), attempt a quick read-only resolution (grep, knowledge file) before involving the user.
2. Bundle genuinely unanswered questions into a single `AskUserQuestion` call.
3. Append answers to the battle plan as:
   ```markdown
   ## User Clarifications
   - Q: [question] → A: [answer]
   ```

Then go to Phase 4.5 — approval happens there, after the coverage check.

---

## Phase 4.5: Cross-Artifact Coverage Check (orchestrator, no sub-agent)

Catch plan gaps **before** code exists, not at review time. Read the Jira context block, `battle-plan.md` (including `## User Clarifications`) and write `.claude/investigations/<dir>/coverage-check.md`:

```markdown
## Acceptance criteria → plan
| # | Acceptance criterion (verbatim, or derived for bugs) | Plan step(s) | Status |
|---|------------------------------------------------------|--------------|--------|
| AC1 | ... | Step 2, Step 4 | covered / partial / MISSING |

## Plan → acceptance criteria
- Plan steps with no AC behind them: [step] — justified prerequisite / SCOPE CREEP

## Plan → tests (TDD)
| Plan step | Failing-first test that proves it (unit / Playwright API / e2e) | Status |
|-----------|------------------------------------------------------------------|--------|
| Step 2 | `Application.UnitTests` — ... | planned / NONE |

## Contradictions
- [clarification answer, comment, or investigator finding that the plan body does not reflect yet]

## Verdict
CLEAN | GAPS FOUND
```

Rules:
- For a **Bug** with no explicit AC, derive one AC: "the repro steps from the ticket no longer reproduce, and the expected behaviour holds".
- A plan step with no test is a gap per `.claude/rules/public/test-coverage.md` — unless the constraint genuinely can't be tested, in which case say so explicitly.
- A plan step with no AC is either a justified prerequisite (say why) or scope creep per `.claude/rules/public/scope-boundary.md` — never silently keep it.
- Contradictions mean the plan body is stale: update the affected battle-plan steps to match the clarification, then re-check.

Resolve gaps:
1. Gaps the orchestrator can close from evidence already in hand (add a missing test to a plan step, update a stale step) → update `battle-plan.md`, mark the row resolved.
2. Gaps that need intent (MISSING AC with no obvious plan step, suspected scope creep, untestable AC) → bundle into one `AskUserQuestion`, append answers to `## User Clarifications`, update the plan.

Re-run the check after changes until the verdict is CLEAN or every remaining gap is explicitly accepted by the user (record which in `coverage-check.md`).

Finally, present the battle plan summary plus the coverage verdict and ask: "Approve and proceed to execution?" (yes / refine / abort) via `AskUserQuestion`.

Do NOT proceed to Phase 5 without explicit user approval.

---

## Phase 5: Code Execution

Spawn ONE @code-executor sub-agent. Pass in the prompt:
- Full path to `battle-plan.md`
- Full path to the `## User Clarifications` section (same file)
- Working directory path for each repo to be modified (from knowledge files)

The @code-executor's standing rules (no tests, no git, stop-on-ambiguity) are defined in its agent file — do not repeat them in the prompt.

**Do NOT include code snippets, line numbers, or exact method signatures in the prompt.** The battle plan describes desired behaviour — the @code-executor reads the live code and derives the implementation. Over-specifying the prompt turns the @code-executor into a copy-paste machine and causes it to patch on top of bad code without noticing.

After the agent returns:
- Check whether `.claude/investigations/<dir>/execution-notes.md` was written.
- If yes, read it, surface the blocker to the user, and ask how to proceed before continuing.

### Post-execution sanity gate (orchestrator, before Phase 5.5)

Run `git diff` in each modified repo for a **quick sanity check — not a full review**. The deep correctness + cleanup review is Phase 5.5, done by a fresh agent; do not pre-empt it by hunting for bugs or pattern issues here. Confirm only:
1. The @code-executor stayed in scope — no unrelated files, no "while I'm here" changes.
2. The diff actually addresses the battle plan (not empty, not obviously truncated).
3. No `execution-notes.md` blocker was written (if it was, handle per Guard Clause 5 before continuing).

If the @code-executor blew scope or produced an empty/garbled diff, loop back to the @code-executor before review. Otherwise hand the diff straight to Phase 5.5.

---

## Phase 5.5: Code Review — primarily bugs (in the bug-convergence loop)

A fresh mind reviews the change for **correctness** before any tests run. The @correctness-reviewer is a separate agent from the @code-executor and **never edits code** — it proposes; the @code-executor applies. Bugs are its priority; it may *also* note quality/cleanup opportunities in a secondary section. The deep cleanup pass is Phase 8.5 — but overlap between the two is a deliberate corroborating signal, not a conflict.

**Why bugs run in the loop:** every @code-executor run (the initial one and every Phase 8 fix) can introduce a bug, so bug review fires on every code change.

**Invariant this phase protects:** tests always run last, on code that has been bug-reviewed. Code must never reach Phase 7 without passing through code review.

### Step 1 — Spawn the @correctness-reviewer

Spawn ONE @correctness-reviewer sub-agent. Pass in the prompt:
- Path to `battle-plan.md` (the intended change)
- The working directory path for each repo with changes
- Output path: `.claude/investigations/<dir>/code-review-notes.md`

It reads `git diff` in each modified repo and reviews primarily for **Bugs / Correctness**, with an optional secondary section of quality/cleanup observations (its charter is in its agent file). It writes `code-review-notes.md` and edits nothing.

### Step 2 — Triage (orchestrator)

Read `code-review-notes.md`. For **bug findings**: accept only if the finding names a root cause and a concrete failure scenario. Reject anything symptom-only with no root-cause trace (per @.claude/rules/personal/investigation-rules.md — a symptom fix introduces new bugs). Carry any **quality/cleanup observations** forward to Phase 8.5 — if the @simplifier independently raises the same item, treat that corroboration as a strong reason to apply it.

Bundle the accepted findings and present them to the user via `AskUserQuestion` (apply all / pick specific / skip) **before** any code changes.

### Step 3 — Apply via the @code-executor (single writer)

Relaunch ONE @code-executor with a delta prompt:
- Path to `battle-plan.md`
- Path to `code-review-notes.md` plus the explicit list of ACCEPTED findings to apply
- Working directory paths

The @code-executor applies only the accepted findings under its standing rules. The @code-executor remains the only agent that touches source.

### Step 4 — Lightweight re-check (orchestrator, no agent)

After the @code-executor returns, run `git diff` again and confirm each accepted finding was addressed. **Do NOT relaunch the @correctness-reviewer to review its own applied fixes** — that re-check is the orchestrator's job. The @correctness-reviewer only re-runs when genuinely new code is written (e.g. a Phase 8 fix loop). Bound any extra pass to one additional round.

If no findings were accepted (clean diff), skip Steps 3–4 and proceed.

---

## Phase 6: Build Test Plan (orchestrator, no sub-agent)

Read:
- `battle-plan.md` (what changed and why)
- `git diff` in each modified repo (exact lines changed)
- Acceptance criteria from the Jira context block
- `coverage-check.md` — every AC and every planned test from Phase 4.5 must map to at least one entry in the test plan

Write `.claude/investigations/<dir>/test-plan.md` with **all three sections populated**. This is a hard requirement — do not skip a section without an explicit reason.

**Section inclusion rules:**
- **Backend Unit / Integration Tests**: always include. If no relevant test exists, state that explicitly and note the coverage gap.
- **Backend HTTP Smoke Tests**: always include for any ticket touching an API endpoint. Use credentials from the knowledge file of the `role: frontend` repo (test accounts section). Cover both the happy path and the failing/buggy path.
- **UI E2E Tests**: always include when the ticket has any frontend component, visible behavior, navigation, or user action. For bug tickets, the E2E steps must reproduce the exact steps-to-reproduce from the Jira description using a browser against the running local stack. Do not substitute HTTP calls for UI steps — both must be present.

```markdown
## Backend Unit / Integration Tests
- Test filter: `dotnet test --filter "..."`
- What to verify: [specific behavior]

## Backend HTTP Smoke Tests
- Endpoint: METHOD /path
- Headers: { Authorization: Bearer <token> }
- Body: { ... }
- Expected status: 200
- Expected response shape: { ... }

## UI E2E Tests
- Prerequisites: logged in as <role> at <URL>
- Step 1: Navigate to <page>
- Step 2: [user action]
- Expected: [DOM state, visible element, or navigation outcome]
```

---

## Phase 7: Testing

Spawn ONE @test-runner sub-agent. Pass in the prompt:
- Path to `test-plan.md`
- Output path: `.claude/investigations/<dir>/test-results.md`
- Health URL for the local-dev stack (from knowledge file of the `role: infra` repo)

The @test-runner's read-only rules and output format are defined in its agent file.

---

## Phase 8: Triage and Loop

Read `test-results.md`. For each FAIL or ERROR:

Classify:
- **Our change caused this** — must fix before approving
- **Pre-existing / unrelated** — note and optionally accept
- **Environment issue** (stack not running, missing token) — resolve environment and re-run @test-runner
- **Acceptance-criteria gap** — clarify with user

Surface failures to the user via `AskUserQuestion` with options:
- Fix and re-run → loop back to Phase 5 for the fix, then **re-run Phase 5.5** on the new code before re-testing (the re-entry loop: never re-test unreviewed code)
- Accept as out-of-scope → proceed with note
- Abort → stop entirely

When all failures are resolved or accepted, the bug-convergence loop is done (tests green). Proceed to **Phase 8.5 (Simplify)** — do NOT jump to commit yet.

---

## Phase 8.5: Simplify — cleanup only (once, after bugs converge)

Now that the change is correct and tests are green, run the cleanup pass **once** on the final, stable diff. This is the quality counterpart to Phase 5.5's correctness review, deliberately separated so it runs on settled code instead of a moving target.

### Step 1 — Spawn the @simplifier

Spawn ONE @simplifier sub-agent. Pass in the prompt:
- Path to `battle-plan.md`
- The working directory path for each repo with changes
- Output path: `.claude/investigations/<dir>/simplify-notes.md`

It reads the final `git diff` and proposes **reuse / simplification / efficiency / altitude** cleanups only — no bug hunting (its charter is in its agent file). It writes `simplify-notes.md` and edits nothing.

### Step 2 — Triage (orchestrator)

Read `simplify-notes.md` alongside any quality/cleanup observations carried forward from Phase 5.5's `code-review-notes.md`. Accept proposals that reuse a confirmed existing helper or match an established codebase pattern; reject premature abstractions or taste-only changes. **Any item flagged by BOTH the @correctness-reviewer and the @simplifier is corroborated — treat it as a high-confidence accept.** If the @simplifier flagged a **Possible correctness concern**, route it back to a Phase 5.5 @correctness-reviewer pass — do not apply it as a cleanup.

Bundle accepted proposals and present to the user via `AskUserQuestion` (apply all / pick specific / skip) before any code changes.

### Step 3 — Apply via the @code-executor (single writer)

If any proposals are accepted, relaunch ONE @code-executor with a delta prompt (battle-plan path, `simplify-notes.md` path + accepted list, working dirs). The @code-executor remains the only agent that touches source.

### Step 4 — Final validation test (MANDATORY if anything was applied)

Simplify mutates code, so it cannot be the last step. If Step 3 applied any change:
1. Orchestrator scrutinizes the cleanup diff (`git diff`). If it is large or structural, run one @correctness-reviewer (bugs) pass on just that diff before testing.
2. **Re-run Phase 7** (@test-runner) as the final validation gate.
3. If the final test fails, treat it as a Phase 8 failure: fix → Phase 5.5 → Phase 7, then return here.

If no cleanup was applied (clean diff or all skipped), no extra test is needed — proceed.

When the final diff is correct, clean, and tests are green, ask the user: "All review and tests complete. Proceed to create the branch?" via `AskUserQuestion`.

---

## Phase 9: Branch Check Only

Only after explicit user approval. The working branch was already created in Phase 1.5 — this phase does not create one. For each repo with working-tree changes:

1. `git branch --show-current` must equal the branch recorded in Phase 1.5. If it doesn't, STOP and tell the user — never switch branches with changes in the working tree.
2. If a repo has changes but got no branch in Phase 1.5 (it was added to scope later), create it now from the current branch using the Phase 1.5 naming rule — `git checkout -b` carries the unstaged changes over.

This phase stops here. `git add` and `git commit` are never part of this skill's automated steps — leave the working-tree changes unstaged on the new branch. Staging and committing are the user's own action to take whenever they choose, outside this skill.

**Hard rules:**
- Never run `git add` or `git commit`
- Never `git push`
- Never `--force` anything
- Never `--no-verify`
- Never branch off anything other than the latest `<integration>` branch (the ticket's fix-version branch, e.g. `dev_4.6`), or the user-named base branch synced with it (Phase 1.5)

After the branch check, proceed directly to Phase 9.5 (do not print a final message yet — the resolution log below is part of the same step).

---

## Phase 9.5: Resolution Log

Only runs for Jira-ticket inputs (skip for free-text questions — there's no `<TICKET-ID>` to file it under).

Write `.claude/resolutions/<TICKET-ID>.md` (create the `resolutions/` directory if it doesn't exist yet). This is a durable, ticket-indexed record separate from the timestamped `.claude/investigations/<date-slug>/` artifacts — its job is fast recall in a future session ("what did we do for HOOP-1225 and why"), not a full investigation trail.

**If a resolution file for this ticket already exists** (re-entering the same ticket, or a Phase 8 loop concluded after the file was first written): update it in place rather than creating a duplicate — append to "What changed" / "Known gaps", don't overwrite prior entries.

Source the content from what you already have in-hand — the battle plan, the final `git diff`, the `## User Clarifications` answers, and anything surfaced during triage. Do not re-investigate to fill this in.

```markdown
# <TICKET-ID>: <title>

**Date**: <today's date>
**Repos changed**: <repo-slug>: `<branch-name>` (not staged, not committed, not pushed)

## What changed
- <concrete change, with file:line references where useful>

## Key decisions
- <decision> — **Why**: <the reason, especially if it overrode an obvious-looking default>

## Known gaps / follow-ups
- <anything explicitly deferred, out-of-scope, or flagged but not fixed — including pre-existing issues discovered along the way>
```

Keep it terse — a teammate (or future you) should be able to read it in under a minute. Favor the "why" over restating the diff; the diff is already in git.

Final message to user:
```
Branch created locally (changes left unstaged — stage/commit yourself when ready):
  <repo-1>: feature|bugfix/<TICKET-ID>
  <repo-2>: feature|bugfix/<TICKET-ID>

Resolution log: .claude/resolutions/<TICKET-ID>.md (local only — see below)

Run /pickup <TICKET-ID> to create a portable checkpoint file.
```

**Note on visibility**: `.claude/resolutions/` lives in this repo's git-ignored `.claude/` folder — it is never shared via git. Flag that in the final message so the user isn't surprised it doesn't show up for teammates or a fresh clone.

---

## Phase 10: Stop

Do not run /pickup automatically. The user invokes it when they want a checkpoint. The pickup skill reads:
- `.claude/investigations/*<TICKET-ID>*/` — all investigation, execution-notes, and test-results files
- `git diff` vs the base branch

And produces `.claude/investigations/<TICKET-ID>-pickup.md` — a single self-contained document for cold-start continuation (PR reviews, handoffs, resumed sessions).

---

## Output Directory

All investigation and execution artifacts are written to:
```
.claude/investigations/<date-slug>/
├── <repo-slug>.md          (from @repo-investigator)
├── battle-plan.md          (from @investigation-synthesizer)
├── coverage-check.md       (from orchestrator, Phase 4.5)
├── execution-notes.md      (from @code-executor, if it hit a blocker)
├── code-review-notes.md    (from @correctness-reviewer, Phase 5.5)
├── test-plan.md            (from orchestrator, Phase 6)
├── test-results.md         (from @test-runner)
└── simplify-notes.md       (from @simplifier, Phase 8.5)
```

Each investigation run creates a new timestamped directory, preserving history.

Separately, one durable file per ticket (not timestamped, updated in place across re-entries):
```
.claude/resolutions/<TICKET-ID>.md   (from orchestrator, Phase 9.5)
```

---

## Guard Clauses

**1. Missing knowledge file**
```
If a relevant repo has no .claude/knowledge/<slug>.md:
  → STOP and tell user which file is missing
```

**2. Directory collision**
```
If .claude/investigations/<date-slug>/ already exists:
  → Append seconds to slug
  → Proceed without overwriting
```

**3. Agent failure**
```
If any agent fails to produce its output file:
  → Report which agent failed
  → Do not silently skip; surface to user
```

**4. Unverified findings**
```
If agent marks anything INSUFFICIENT EVIDENCE:
  → Label it as unverified in the battle plan
  → Do NOT present unverified findings as facts
```

**5. Executor blocker**
```
If execution-notes.md exists after Phase 5:
  → Read it and surface to user before Phase 6
  → Do not build a test plan against incomplete changes
```

**6. Stack not running (Phase 7)**
```
If @test-runner reports "stack not running":
  → Remind user to run `make start` in career-path-local-dev
  → Re-run Phase 7 only (do not loop back to Phase 5)
```

**7. @correctness-reviewer / @simplifier edited source (Phase 5.5 / 8.5)**
```
If `git diff` changes appear after a @correctness-reviewer or @simplifier ran (they must
only write their notes file):
  → Treat as a contract violation; discard those edits
  → @correctness-reviewer and @simplifier propose only — the @code-executor is the single writer
```

**8. Re-test without re-review**
```
Never spawn the @test-runner on code changed after the last @correctness-reviewer pass.
  → Any @code-executor run (initial, Phase 8 fix, or Phase 8.5 cleanup) must be followed
    by a review before Phase 7: bug fixes → Phase 5.5; cleanup → the Phase 8.5
    diff scrutiny / optional @correctness-reviewer pass. Tests run last, on reviewed code.
```

**9. Simplify without final test**
```
If Phase 8.5 applied any cleanup, the final validation test (re-run Phase 7) is
mandatory before Phase 9.
  → Never commit a simplified diff that no test ran against.
```

**10. Resolution log for free-text input**
```
If the original input was a free-text question (no <TICKET-ID>), skip Phase 9.5 —
there's no ticket to file the resolution under.
```

**11. Uncommitted changes during sync (Phase 0)**
```
If Agent A (repo sync) reports uncommitted changes in either repo:
  → It must NOT stash, commit, or discard anything, and must NOT guess.
  → Orchestrator stops and asks the user (stash / commit / abort) via AskUserQuestion.
  → Do not proceed to Phase 1 until the user resolves it. Stalling here is correct,
    not a failure — never route around an uncommitted-changes report.
```

**12. Execution without a coverage check**
```
Never spawn the @code-executor (Phase 5) unless coverage-check.md exists and its
verdict is CLEAN or every remaining gap is recorded as accepted by the user.
  → If the battle plan changed after the check (refine loop), re-run Phase 4.5 first.
```

---

## Agents Involved

| Agent | Role |
|-------|------|
| Repo Sync agent (`general-purpose`) | Phase 0: syncs both repos to latest `dev`; reports (never resolves) uncommitted changes |
| Jira Fetch agent (`general-purpose`) | Phase 0: fetches ticket, builds context block (ticket input only) |
| @repo-investigator | Gathers evidence per sub-question |
| @spec-investigator | Answers spec/doc sub-questions |
| @investigation-synthesizer | Synthesizes all findings → battle-plan.md |
| @code-executor | Implements code changes per battle plan |
| @correctness-reviewer | Bugs/correctness review of the diff → code-review-notes.md (Phase 5.5, in loop; proposes, never edits) |
| @simplifier | Cleanup/reuse/altitude review of the diff → simplify-notes.md (Phase 8.5, once; proposes, never edits) |
| @test-runner | Runs tests, writes test-results.md |
</content>
