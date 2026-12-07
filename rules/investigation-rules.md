---
name: investigation-rules
applies_to: investigation, debugging, bug fixing
trigger: always_on
---

# Investigation & root-cause rules

- **State confidence percentage before non-trivial code changes**:
  - 95–100% (confirmed by source/logs): proceed.
  - 70–94% (plausible but unconfirmed): state uncertainty and ask before writing code.
  - Below 70% (hypothesis only): do not write code — investigate further first.
- **Back behaviour claims with `file:line` citations** — unverified summaries are assumptions, not facts.
- **Read logs before source code** when debugging empty, null, or unexpected responses.
- **Trace root cause before writing a fix** — never patch symptoms or infer causation from test failure patterns alone without log/source confirmation.
- **Store per-project artifacts in `.ai/`**:
  - `.ai/investigations/<date-slug>/` for investigations and pickup files
  - `.ai/implementations/<date-slug>/` for battle plans, execution notes, coverage checks, review notes
  - `.ai/resolutions/<TASK-ID>.md` for durable resolution summaries
