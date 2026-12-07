---
name: comment-policy
applies_to: writing new code, cleaning up existing code
trigger: always_on
---

# Comment policy

Never write comments in source, tests, or test names — no explanatory comments,
no ticket IDs, and no narration of the change ("renamed from X", "updated per
ticket", "now uses Y instead of Z", "fix for…"). Make intent clear through
naming and structure instead.

Task context belongs in the branch name, PR, and `.ai/resolutions/` — not in
the code. Don't remove comments that already existed before your change unless
the task is a cleanup of that code.
