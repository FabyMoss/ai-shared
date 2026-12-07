---
name: regression-check-rules
applies_to: code review, testing, UI changes
trigger: always_on
---

# Regression checks

Before calling a change done, check that nothing that worked before is broken:

- **Blast radius**: identify every shared module, helper, API contract, or UI component touched and check its consumers.
- **Functional**: run unit/integration tests for affected consumers (or the full suite when shared code changed).
- **Visual**: when layout, markup, or styles change, check desktop and smaller viewports for horizontal overflow, clipped/overlapping text, and broken spacing.
- **Honest reporting**: anything not checked must be reported as not checked, never as passed.
