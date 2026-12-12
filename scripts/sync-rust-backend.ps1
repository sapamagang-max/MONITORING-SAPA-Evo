$ErrorActionPreference = "Stop"

$RootDir = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$SrcDir = Join-Path $RootDir "backend-rust"
$TempadRoot = Join-Path (Split-Path -Parent $RootDir) "TemPad-SAPA"
$DstDir = Join-Path $TempadRoot "backend-rust"

if (-not (Test-Path $TempadRoot)) {
  Write-Error "Folder ..\TemPad-SAPA tidak ditemukan di: $TempadRoot"
  exit 1
}

New-Item -ItemType Directory -Force -Path $DstDir | Out-Null
Copy-Item (Join-Path $SrcDir "Cargo.toml") $DstDir -Force
if (Test-Path (Join-Path $SrcDir "Cargo.lock")) {
  Copy-Item (Join-Path $SrcDir "Cargo.lock") $DstDir -Force
}
Copy-Item (Join-Path $SrcDir ".env.example") $DstDir -Force

$DstSrc = Join-Path $DstDir "src"
if (Test-Path $DstSrc) {
  Remove-Item $DstSrc -Recurse -Force
}
Copy-Item (Join-Path $SrcDir "src") $DstSrc -Recurse -Force

Write-Host "Sinkronisasi backend-rust -> ..\TemPad-SAPA\backend-rust selesai." -ForegroundColor Green
