---
name: edge-case-checklist
applies_to: automated testing, code review, manual/UI testing
trigger: always_on
---

# Edge-case checklist

Shared baseline of what "edge cases" means across the pipeline:

- Empty / null / undefined inputs, empty arrays, empty strings.
- Boundary values: zero, negative numbers, max length, pagination edges (first page, last page, single item, zero items).
- Wrong or missing permissions/roles, if the change touches access control.
- Concurrent or out-of-order actions, if the change touches shared state.
- Malformed or unexpected API responses (wrong shape, extra fields, missing fields) if the change consumes an API.
- Re-running the exact repro steps from the original bug report, if one exists, to confirm the original failure is actually gone.

Pick the items relevant to what actually changed; don't mechanically run through irrelevant checks.
