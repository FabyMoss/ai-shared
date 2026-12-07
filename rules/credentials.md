---
name: credentials
applies_to: all agents
trigger: always_on
---

# Credentials

Any agent or script that needs a token, API key, session cookie, or other secret
reads it from an environment variable (or `.env` excluded by `.gitignore`) — never
asks the user to paste one into chat, never hardcodes one, and never logs its
value in a report or terminal output.

If a required environment variable is missing or empty, stop immediately and tell
the user exactly which variable is missing and how to set it. Do not guess,
fabricate data, or proceed as if the call succeeded.
