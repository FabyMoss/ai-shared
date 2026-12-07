---
name: artifact-hygiene
applies_to: all agents
trigger: always_on
---

# Artifact hygiene

Any screenshot, HTML dump, log file, or throwaway script produced during work
must go into the session scratchpad or `.ai/` (git-ignored) — never left as
debris in the repository working tree.

Before finishing, check `git status --short` (if inside a git repo) and remove
any stray untracked files produced by tooling.
