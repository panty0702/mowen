# Run after npm run desktop:package. No credentials or user profiles are read.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem
$root = Split-Path -Parent $PSScriptRoot
$version = (Get-Content -LiteralPath (Join-Path $root 'package.json') -Raw | ConvertFrom-Json).version
if ($version -notmatch '^\d+\.\d+\.\d+([-+][\w.-]+)?$') { throw 'Invalid version' }
$out = Join-Path $root 'release'
$source = Join-Path $out 'win-unpacked'
$setup = Join-Path $out "Mowen-Setup-$version-x64.exe"
$portable = Join-Path $out "Mowen-Portable-$version-x64.zip"
$program = Get-Item -LiteralPath (Join-Path $source 'Mowen.exe')
if ($program.VersionInfo.FileVersion -ne $version) { throw 'Mismatched executable version' }
foreach ($required in @($setup, (Join-Path $source 'resources/THIRD-PARTY-NOTICES.txt'), (Join-Path $source 'resources/app.asar'))) {
  if (!(Test-Path -LiteralPath $required -PathType Leaf)) { throw "Missing $required" }
}
$staging = Join-Path $out ("portable-" + [guid]::NewGuid().ToString("N") + ".tmp")
[System.IO.Compression.ZipFile]::CreateFromDirectory($source, $staging, [System.IO.Compression.CompressionLevel]::Optimal, $false)
Move-Item -LiteralPath $staging -Destination $portable -Force
$hashes = foreach ($file in @($setup, $portable)) {
  (Get-FileHash -Algorithm SHA256 -LiteralPath $file).Hash.ToLowerInvariant() + '  ' + (Split-Path -Leaf $file)
}
$hashes | Set-Content -LiteralPath (Join-Path $out 'SHA256SUMS.txt') -Encoding ascii
$hashes
