---
name: existing-pattern-rules
applies_to: design, implementation
trigger: always_on
---

# Check existing implementations first

- Before proposing a design or writing code, search the codebase for the same or a similar feature already built (e.g. sorting, filters, pagination, helpers) and see how it is solved.
- Cite existing files (`file:line`) in the plan and reuse established contracts and helpers.
- If a different approach is chosen, explicitly state why the existing pattern does not fit.
