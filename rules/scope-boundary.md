---
name: scope-boundary
applies_to: all agents
trigger: always_on
---

# Scope boundary

- Stay strictly inside the confirmed project and task scope.
- Do not modify unrelated files, adjacent components, or other repos without explicit user confirmation.
- If lateral breakage surfaces outside the blast radius, fix the feature code causing it rather than silently patching unrelated files.
- Read-only cross-repo investigation is allowed; writing outside confirmed scope requires asking first.
