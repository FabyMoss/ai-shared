param(
    [Parameter(Mandatory = $true)]
    [string]$ProjectPath,
    [string]$ProjectName = ""
)

$ErrorActionPreference = "Stop"
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)

Add-Type -Namespace InitProject -Name NativePath -MemberDefinition @'
[System.Runtime.InteropServices.DllImport("kernel32.dll", CharSet = System.Runtime.InteropServices.CharSet.Unicode)]
public static extern uint GetLongPathName(string shortPath, System.Text.StringBuilder longPath, uint bufferLength);
'@

function Get-LongPath {
    param([string]$Path)
    $buffer = New-Object System.Text.StringBuilder 32767
    if ([InitProject.NativePath]::GetLongPathName($Path, $buffer, $buffer.Capacity) -gt 0) {
        return $buffer.ToString().TrimEnd('\')
    }
    return $Path.TrimEnd('\')
}

function Write-NewFile {
    param([string]$Path, [string]$Content)
    if (Test-Path $Path) {
        Write-Output "skip     $Path (exists)"
        return
    }
    [System.IO.File]::WriteAllText($Path, $Content.Replace("`r`n", "`n"), $utf8NoBom)
    Write-Output "created  $Path"
}

function Set-ProjectJunction {
    param([string]$LinkPath, [string]$TargetPath)
    if (-not (Test-Path $LinkPath)) {
        New-Item -ItemType Junction -Path $LinkPath -Target $TargetPath | Out-Null
        Write-Output "linked   $LinkPath -> $TargetPath"
        return
    }
    $item = Get-Item $LinkPath -Force
    $currentTarget = @($item.Target)[0]
    if ($item.LinkType -ne "Junction") {
        Write-Warning "$LinkPath is a real folder, not a junction to $TargetPath. Move its contents into $TargetPath, delete it, then re-run."
    } elseif ((Get-LongPath ($currentTarget -replace '^\\\?\?\\', '')) -ne (Get-LongPath $TargetPath)) {
        Write-Warning "$LinkPath points to $currentTarget instead of $TargetPath."
    } else {
        Write-Output "ok       $LinkPath"
    }
}

if (-not (Test-Path $ProjectPath)) {
    New-Item -ItemType Directory -Path $ProjectPath -Force | Out-Null
}

$root = Get-LongPath (Resolve-Path $ProjectPath).Path
if (-not $ProjectName) {
    $ProjectName = Split-Path $root -Leaf
}

foreach ($dir in @(".ai\knowledge", ".ai\investigations", ".ai\implementations", ".ai\resolutions", ".agents\skills", ".agents\rules", ".claude")) {
    New-Item -ItemType Directory -Path (Join-Path $root $dir) -Force | Out-Null
}

Set-ProjectJunction -LinkPath (Join-Path $root ".claude\skills") -TargetPath (Join-Path $root ".agents\skills")
Set-ProjectJunction -LinkPath (Join-Path $root ".claude\rules") -TargetPath (Join-Path $root ".agents\rules")

Write-NewFile -Path (Join-Path $root ".ai\knowledge\README.md") -Content @"
# $ProjectName - Knowledge Base

Durable, committed project context: architecture, stack decisions, conventions, runbooks.
"@

Write-NewFile -Path (Join-Path $root "AGENTS.md") -Content @"
# $ProjectName - Agent Instructions

Project source of truth for Claude Code and Gemini (Antigravity).

## Project-specific rules and skills

- Rules: ``.agents/rules/<rule>.md`` (add ``trigger: always_on`` frontmatter for Antigravity)
- Skills: ``.agents/skills/<skill-name>/SKILL.md``
"@

Write-NewFile -Path (Join-Path $root "CLAUDE.md") -Content "@AGENTS.md`n"

$gitignorePath = Join-Path $root ".gitignore"
$requiredIgnores = @(".ai/investigations/", ".ai/implementations/", ".ai/resolutions/", ".claude/skills", ".claude/rules")
$existingIgnores = @()
if (Test-Path $gitignorePath) {
    $existingIgnores = @(Get-Content $gitignorePath | ForEach-Object { $_.Trim() })
}
$missingIgnores = @($requiredIgnores | Where-Object { $existingIgnores -notcontains $_ })
if ($missingIgnores.Count -gt 0) {
    $prefix = ""
    if (Test-Path $gitignorePath) {
        $existingBytes = [System.IO.File]::ReadAllBytes($gitignorePath)
        if ($existingBytes.Length -gt 0 -and $existingBytes[-1] -ne 10) {
            $prefix = "`n"
        }
    }
    [System.IO.File]::AppendAllText($gitignorePath, $prefix + ($missingIgnores -join "`n") + "`n", $utf8NoBom)
    Write-Output "updated  $gitignorePath (+$($missingIgnores -join ', '))"
}

Write-Output "Initialized dual-agent structure in: $root"
