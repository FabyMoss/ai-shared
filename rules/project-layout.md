---
name: project-layout
applies_to: all agents
trigger: always_on
---

# Project layout

Shared rules live in `~/.ai-shared/rules/` and shared skills in `~/.ai-shared/skills/`; both Claude Code and Gemini (Antigravity) load them automatically.

New projects are initialized with `~/.ai-shared/init-project.cmd -ProjectPath <path>`. Re-run it after cloning to restore the git-ignored `.claude/skills` and `.claude/rules` junctions.

```
<project-root>/
├── AGENTS.md            # Project source of truth (Antigravity reads it; CLAUDE.md imports it via @AGENTS.md)
├── CLAUDE.md
├── .agents/
│   ├── skills/          # Project skills (committed); .claude/skills is a junction to it
│   └── rules/           # Project rules (committed); .claude/rules is a junction to it
└── .ai/
    ├── knowledge/       # Durable architecture/repo notes (committed)
    ├── investigations/  # <date-slug>/ investigations and pickup files (git-ignored)
    ├── implementations/ # <date-slug>/ battle plans, coverage checks, review notes (git-ignored)
    └── resolutions/     # <TASK-ID>.md durable resolution logs (git-ignored)
```
