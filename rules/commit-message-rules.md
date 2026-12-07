---
name: commit-message-rules
applies_to: git commits
trigger: always_on
---

# Commit message rules

- Keep the commit message subject line to a maximum of 6 words (not counting a leading ticket ID prefix like `PROJ-123:`).
- Commits must be subject-line only — no body, no description, no bullet list of changes.
- Never append a `Co-Authored-By:` trailer for any AI agent (Claude, Gemini, etc.) to commits or PR descriptions.
