#!/usr/bin/env pwsh

<#
.SYNOPSIS
find-lines.ps1 - Print the 1-based line numbers in a text file where a regex pattern matches, plus the matched line (optional).

.DESCRIPTION
Usage:
  find-lines.ps1 [-Path] <file> [-Pattern] <regex> [-ShowLines] [-Context <n>]

.PARAMETER Path
    File to scan (literal path, no wildcards).

.PARAMETER Pattern
    Regular expression to search for.

.PARAMETER ShowLines
    Also print the matching line content.

.PARAMETER Context
    Number of lines to print before/after each match.
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory = $true, Position = 0)]
    [string]$Path,

    [Parameter(Mandatory = $true, Position = 1)]
    [string]$Pattern,

    [switch]$ShowLines,

    [int]$Context = 0
)

try {
    $content = Get-Content -LiteralPath $Path -Raw -ErrorAction Stop
} catch {
    Write-Error "find-lines: cannot read '$Path' : $($_.Exception.Message)"
    exit 1
}

$regex = New-Object System.Text.RegularExpressions.Regex($Pattern, [System.Text.RegexOptions]::IgnoreCase)

$index = 0
$matchLines = New-Object System.Collections.Generic.List[int]

foreach ($line in $content.Split([Environment]::NewLine()[$null], [StringSplitOptions]::RemoveEmptyEntries)) {
    $index++
    if ($regex.IsMatch($line)) {
        $matchLines.Add($index) | Out-Null
    }
}

if ($matchLines.Count -eq 0) {
    Write-Output "No matches for pattern '$Pattern' in $Path"
    exit 0
}

foreach ($ml in $matchLines) {
    Write-Output "line $ml"
    if ($ShowLines) {
        $lineText = (Select-String -InputObject $content -Pattern $Pattern -SimpleMatch:$false | Where-Object { $_.LineNumber -eq $ml } | Select-Object -First 1).Line
        Write-Output "  $ml | $lineText"
    }
}

exit 0