---
name: git-safety
applies_to: all agents
trigger: always_on
---

# Git safety

- Never silently stash, discard, or overwrite uncommitted work. If a repo has uncommitted changes that don't belong to the current task, stop and ask the user how to proceed.
- Never blind-stage. Review `git status` and `git diff` before staging; stage only what belongs to the current change.
- Never bypass a hook (`--no-verify`) or force an operation over a genuine failure.
- Never force-push, rebase interactively, or rewrite shared branch history without explicit user instruction.
- Never run `git add`, `git commit`, or `git push` automatically unless the user explicitly asks for it.
