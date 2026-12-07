---
name: test-coverage
applies_to: writing new code, fixing bugs
trigger: always_on
---

# Test coverage

Every feature, business rule, and bug fix ships with automated tests that fail
without the change and pass with it.

1. Cover both logic (unit/integration tests) and contracts/flows (API or UI tests where applicable).
2. Run the relevant test suite locally and confirm green before calling the work done.
3. Keep suites healthy — fix or update broken tests; never skip or comment them out to move faster.
4. Apply the edge-case checklist when designing test cases.
