---
name: escalation-policy
applies_to: all agents
trigger: always_on
---

# Escalation policy — flag, don't guess

Any agent that hits a genuine ambiguity — conflicting signals, a design/UX
judgment call, an unclear acceptance criterion, a requirement that could
reasonably go two ways — must not resolve it by guessing or picking the
"most likely" answer. Surface it instead.

- List open questions explicitly under a `## Needs user input` section (or ask directly with concrete options).
- Make each question specific enough to answer in one message — never "does this look right?".
- Escalate genuine unknowns about intent or requirements, not routine implementation exploration.
