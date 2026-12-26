# PowerShell 7. Reads only the pinned public source bytes. Never executes,
# prints, uploads, installs, or emits the source or any credentials.
$ErrorActionPreference = 'Stop'
$base = Join-Path $PSScriptRoot 'scratch/tooangel/src'
$files = @(Get-ChildItem -LiteralPath $base -File -Filter '*.js')
if ($files.Count -ne 89) { throw 'Expected the pinned 89 JavaScript files' }
$hashes = [Collections.Generic.List[string]]::new()
$modules = @{}
foreach ($file in $files) {
    if ($file.Name -cnotmatch '^[a-zA-Z0-9_]+\.js$' -or $file.LinkType) { throw 'Unexpected source entry' }
    $bytes = [IO.File]::ReadAllBytes($file.FullName)
    $digest = [Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($bytes)).ToLowerInvariant()
    $hashes.Add($file.Name + ' ' + $digest)
    $modules[$file.BaseName] = [Text.Encoding]::UTF8.GetString($bytes)
}
$hashes.Sort([StringComparer]::Ordinal)
$manifest = [Text.Encoding]::UTF8.GetBytes(($hashes -join [char]10))
$signature = [Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($manifest)).ToLowerInvariant()
if ($signature -ne 'c07206ae4c0ef473a3753de83571df363f1acd76585dd8bc157c9881357290cb') { throw 'Source files do not match the audited revision' }

# Simulate the offline module set in memory only, for import resolution.
$modules.Remove('screepsplus')
$modules.main = $modules.main -replace '(?im)^\s*require\([''"]\./screepsplus[''"]\);\s*$', ''
$modules.config = $modules.config -replace '(?im)^.*(?:password|screepsplus).*$',''
$imports = [Collections.Generic.HashSet[string]]::new([StringComparer]::Ordinal)
$optional = [Collections.Generic.HashSet[string]]::new([StringComparer]::Ordinal)
foreach ($code in $modules.Values) {
    if ($code -match 'screepsplus|XMLHttpRequest|screepspl\.us|<script>|password') { throw 'Unresolved telemetry reference' }
    foreach ($m in [regex]::Matches($code,'require\([''"]([^''"]+)[''"]\)')) {
        $name = $m.Groups[1].Value -creplace '^\./',''
        if ($modules.ContainsKey($name)) { $null = $imports.Add($name) }
        elseif ($name -cin @('friends','config_local','screeps-profiler')) { $null = $optional.Add($name) }
        else { throw 'Missing dependency outside optional list' }
    }
}
[PSCustomObject]@{revision='425189d6601ad6ccc048eb9b1229b10634b0bd58'
    sourceFiles=$files.Count;offlineModules=$modules.Count;resolvedNames=$imports.Count
    optionalNames=($optional -join ', ');engineRun=$false}
