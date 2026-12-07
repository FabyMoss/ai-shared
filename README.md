# ai-shared

Shared rules, skills, hooks, and project init scripts for **Gemini (Antigravity)** and **Claude Code**.

## Target Folder Structure

Clone this repository directly into your home directory as `.ai-shared`:

- **Windows**: `C:\Users\<USERNAME>\.ai-shared` (`%USERPROFILE%\.ai-shared`)
- **macOS / Linux**: `~/.ai-shared`

```text
~ (User Home)
├── .ai-shared/                 # <-- Clone this repo here
│   ├── hooks/
│   │   ├── git-guard.js
│   │   └── git-guard.test.js
│   ├── rules/                  # Shared global rules
│   ├── skills/                 # Shared global skills (adhd, investigate, pickup, skill-inspector)
│   ├── init-project.cmd
│   └── init-project.ps1
├── .gemini/
│   └── config/
│       ├── rules   -> ~/.ai-shared/rules    (Junction / Symlink)
│       ├── skills  -> ~/.ai-shared/skills   (Junction / Symlink)
│       └── hooks.json                       (references ~/.ai-shared/hooks/git-guard.js)
└── .claude/
    ├── rules       -> ~/.ai-shared/rules    (Junction / Symlink)
    ├── skills/
    │   ├── adhd            -> ~/.ai-shared/skills/adhd
    │   ├── investigate     -> ~/.ai-shared/skills/investigate
    │   ├── pickup          -> ~/.ai-shared/skills/pickup
    │   └── skill-inspector -> ~/.ai-shared/skills/skill-inspector
    └── settings.json                        (references ~/.ai-shared/hooks/git-guard.js)
```

## New PC Setup (Windows / PowerShell)

1. Clone into `%USERPROFILE%\.ai-shared`:

```powershell
git clone git@github.com:FabyMoss/ai-shared.git "$env:USERPROFILE\.ai-shared"
```

2. Link **Gemini (Antigravity)** global rules and skills:

```powershell
$shared = "$env:USERPROFILE\.ai-shared"
$gemini = "$env:USERPROFILE\.gemini\config"
New-Item -ItemType Directory -Path $gemini -Force | Out-Null

New-Item -ItemType Junction -Path "$gemini\rules"  -Target "$shared\rules"
New-Item -ItemType Junction -Path "$gemini\skills" -Target "$shared\skills"
```

3. Link **Claude Code** global rules and skills:

```powershell
$shared = "$env:USERPROFILE\.ai-shared"
$claude = "$env:USERPROFILE\.claude"
New-Item -ItemType Directory -Path "$claude\skills" -Force | Out-Null

New-Item -ItemType Junction -Path "$claude\rules" -Target "$shared\rules"
Get-ChildItem "$shared\skills" -Directory | ForEach-Object {
    New-Item -ItemType Junction -Path "$claude\skills\$($_.Name)" -Target $_.FullName
}
```

4. Register the `git-guard.js` hook:
   - In `%USERPROFILE%\.gemini\config\hooks.json`:

```json
{
  "git-guard": {
    "PreToolUse": [
      {
        "matcher": "run_command",
        "hooks": [
          {
            "type": "command",
            "command": "node \"C:\\Users\\<USERNAME>\\.ai-shared\\hooks\\git-guard.js\"",
            "timeout": 10
          }
        ]
      }
    ]
  }
}
```

   - In `%USERPROFILE%\.claude\settings.json` under `"hooks"`:

```json
"PreToolUse": [
  {
    "matcher": "Bash|PowerShell",
    "hooks": [
      {
        "type": "command",
        "command": "node \"C:\\Users\\<USERNAME>\\.ai-shared\\hooks\\git-guard.js\"",
        "timeout": 10
      }
    ]
  }
]
```

## Per-Project Setup

After cloning a project that uses `.agents/`, restore its `.claude/skills` and `.claude/rules` junctions:

```powershell
& "$env:USERPROFILE\.ai-shared\init-project.cmd" -ProjectPath "C:\path\to\project"
```
