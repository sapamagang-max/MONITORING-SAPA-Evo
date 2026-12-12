<#
.SYNOPSIS
  Installer & Setup Otomatis Environment Development Web SAPA (MONITORING-SAPA-Evo + TemPad-SAPA) di Windows 10/11.
.DESCRIPTION
  Script ini bisa dijalankan langsung oleh pengguna atau AI coding assistant di Windows PowerShell:
  1. Memeriksa dan menginstal Git, Node.js LTS, Visual Studio 2022 C++ Build Tools (MSVC linker), Rustup (Cargo/Rustc), dan GitHub CLI via winget.
  2. Meng-clone kedua repo (MONITORING-SAPA-Evo dan TemPad-SAPA) secara berdampingan di folder workspace.
  3. Menginstal dependency npm di kedua repo & menyiapkan file .env dari .env.example.
  4. Opsional menjalankan build static Next.js (`out/`) dan `cargo check` untuk memverifikasi environment siap 100%.

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File .\setup-windows.ps1
  powershell -ExecutionPolicy Bypass -File .\setup-windows.ps1 -WorkspaceDir "D:\Projects\WebSAPA"
#>

param(
  [string]$WorkspaceDir = "",
  [switch]$SkipToolInstall,
  [switch]$SkipPull,
  [switch]$SkipBuild,
  [switch]$WithDocker
)

$ErrorActionPreference = "Stop"

$MonitoringRepoUrl = "https://github.com/sapamagang-max/MONITORING-SAPA-Evo.git"
$TempadRepoUrl = "https://github.com/sapamagang-max/TemPad-SAPA.git"

function Write-Step([string]$Msg) {
  Write-Host "`n==> $Msg" -ForegroundColor Cyan
}

function Write-Ok([string]$Msg) {
  Write-Host "  [OK] $Msg" -ForegroundColor Green
}

function Write-Warn([string]$Msg) {
  Write-Host "  [PERHATIAN] $Msg" -ForegroundColor Yellow
}

function Refresh-SessionPath {
  $machinePath = [System.Environment]::GetEnvironmentVariable("Path", "Machine")
  $userPath = [System.Environment]::GetEnvironmentVariable("Path", "User")
  $cargoBin = Join-Path $env:USERPROFILE ".cargo\bin"
  $parts = @($machinePath, $userPath, $cargoBin) | Where-Object { $_ -and $_.Trim() -ne "" }
  $env:Path = ($parts -join ";")
}

function Has-Command([string]$Name) {
  return $null -ne (Get-Command $Name -ErrorAction SilentlyContinue)
}

function Install-WithWinget([string]$PackageId, [string]$Label, [string]$OverrideArgs = "") {
  if (-not (Has-Command "winget")) {
    Write-Warn "winget tidak tersedia. Install manual: $Label ($PackageId)."
    return $false
  }
  Write-Host "  Menginstal $Label ($PackageId) via winget..." -ForegroundColor White
  $args = @(
    "install",
    "--id", $PackageId,
    "-e",
    "--accept-package-agreements",
    "--accept-source-agreements",
    "--silent"
  )
  if ($OverrideArgs -ne "") {
    $args += @("--override", $OverrideArgs)
  }
  & winget @args
  if ($LASTEXITCODE -ne 0) {
    Write-Warn "winget mengembalikan kode $LASTEXITCODE untuk $Label (mungkin sudah terpasang atau butuh restart terminal)."
    return $false
  }
  return $true
}

# Tentukan WorkspaceDir berdampingan
if ([string]::IsNullOrWhiteSpace($WorkspaceDir)) {
  $scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
  if (Test-Path (Join-Path $scriptDir "package.json")) {
    $WorkspaceDir = Split-Path -Parent $scriptDir
  } else {
    $WorkspaceDir = Join-Path ([Environment]::GetFolderPath("MyDocuments")) "WebTIMSAPAMagang"
  }
}

Write-Step "Workspace target: $WorkspaceDir"
New-Item -ItemType Directory -Force -Path $WorkspaceDir | Out-Null

# 1. Cek & Instal Prerequisites via winget
if (-not $SkipToolInstall) {
  Write-Step "1/5 Memeriksa & menginstal tools wajib Windows..."

  if (-not (Has-Command "git")) {
    Install-WithWinget "Git.Git" "Git for Windows" | Out-Null
    Refresh-SessionPath
  } else {
    Write-Ok "Git sudah terpasang ($(git --version))"
  }

  if (-not (Has-Command "node")) {
    Install-WithWinget "OpenJS.NodeJS.LTS" "Node.js LTS" | Out-Null
    Refresh-SessionPath
  } else {
    Write-Ok "Node.js sudah terpasang ($(node -v), npm $(npm -v))"
  }

  # Cek Visual Studio Build Tools C++ (wajib untuk compile crate Rust di Windows)
  $vsWhere = "${env:ProgramFiles(x86)}\Microsoft Visual Studio\Installer\vswhere.exe"
  $hasVcTools = $false
  if (Test-Path $vsWhere) {
    $vcInstall = & $vsWhere -latest -products * -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath 2>$null
    if (-not [string]::IsNullOrWhiteSpace($vcInstall)) {
      $hasVcTools = $true
    }
  }
  if (-not $hasVcTools) {
    Write-Warn "Microsoft C++ Build Tools (MSVC linker) belum terdeteksi. Menginstal Visual Studio 2022 Build Tools..."
    Install-WithWinget `
      "Microsoft.VisualStudio.2022.BuildTools" `
      "VS 2022 C++ Build Tools" `
      "--wait --quiet --norestart --nocache --add Microsoft.VisualStudio.Workload.VCTools --includeRecommended" | Out-Null
  } else {
    Write-Ok "Visual Studio C++ Build Tools (MSVC) sudah terpasang."
  }

  if (-not (Has-Command "cargo")) {
    Install-WithWinget "Rustlang.Rustup" "Rustup (Rust + Cargo)" | Out-Null
    Refresh-SessionPath
  }

  if (Has-Command "rustup") {
    & rustup default stable-x86_64-pc-windows-msvc 2>$null
    Write-Ok "Rust siap ($(rustc --version), $(cargo --version))"
  } elseif (Has-Command "cargo") {
    Write-Ok "Cargo siap ($(cargo --version))"
  } else {
    Write-Warn "Cargo/Rustc belum masuk PATH sesi ini. Tutup dan buka ulang PowerShell setelah instalasi selesai."
  }

  if (-not (Has-Command "gh")) {
    Install-WithWinget "GitHub.cli" "GitHub CLI (gh)" | Out-Null
    Refresh-SessionPath
  } else {
    Write-Ok "GitHub CLI sudah terpasang."
  }

  if ($WithDocker -and -not (Has-Command "docker")) {
    Install-WithWinget "Docker.DockerDesktop" "Docker Desktop" | Out-Null
  }
}

Refresh-SessionPath

if (-not (Has-Command "git")) {
  Write-Error "Git tidak ditemukan. Buka ulang PowerShell atau instal Git for Windows lalu jalankan script ini lagi."
  exit 1
}
if (-not (Has-Command "node")) {
  Write-Error "Node.js tidak ditemukan. Buka ulang PowerShell atau instal Node.js LTS lalu jalankan script ini lagi."
  exit 1
}

# 2. Clone atau Update kedua repository GitHub secara berdampingan
Write-Step "2/5 Meng-clone / memperbarui repository GitHub..."

$MonitoringDir = Join-Path $WorkspaceDir "MONITORING-SAPA-Evo"
$TempadDir = Join-Path $WorkspaceDir "TemPad-SAPA"

if (-not (Test-Path (Join-Path $MonitoringDir ".git"))) {
  git clone $MonitoringRepoUrl $MonitoringDir
  Write-Ok "Clone MONITORING-SAPA-Evo selesai."
} elseif (-not $SkipPull) {
  git -C $MonitoringDir fetch origin
  Write-Ok "Fetch MONITORING-SAPA-Evo selesai."
}

if (-not (Test-Path (Join-Path $TempadDir ".git"))) {
  git clone $TempadRepoUrl $TempadDir
  Write-Ok "Clone TemPad-SAPA selesai."
} elseif (-not $SkipPull) {
  git -C $TempadDir fetch origin
  Write-Ok "Fetch TemPad-SAPA selesai."
}

# 3. Install npm packages di kedua repo
Write-Step "3/5 Menginstal dependency npm..."
Push-Location $MonitoringDir
try {
  if (Test-Path "package-lock.json") { npm ci } else { npm install }
  Write-Ok "npm MONITORING-SAPA-Evo siap."
} finally {
  Pop-Location
}

Push-Location $TempadDir
try {
  if (Test-Path "package-lock.json") { npm ci } else { npm install }
  Write-Ok "npm TemPad-SAPA siap."
} finally {
  Pop-Location
}

# 4. Siapkan .env dari .env.example jika belum ada
Write-Step "4/5 Menyiapkan file konfigurasi .env (aman, tidak menimpa yang sudah ada)..."
$BackendEnvExample = Join-Path $MonitoringDir "backend-rust\.env.example"
$BackendEnvTarget = Join-Path $MonitoringDir "backend-rust\.env"
if ((Test-Path $BackendEnvExample) -and -not (Test-Path $BackendEnvTarget)) {
  Copy-Item $BackendEnvExample $BackendEnvTarget
  Write-Warn "Dibuat: $BackendEnvTarget -> WAJIB isi DATABASE_URL (Supabase Transaction Pooler 6543), HO_AUTH_SECRET, TEMPAD_AUTH_SECRET!"
} else {
  Write-Ok "backend-rust\.env sudah tersedia."
}

$TempadEnvExample = Join-Path $TempadDir ".env.example"
$TempadEnvTarget = Join-Path $TempadDir ".env.local"
if ((Test-Path $TempadEnvExample) -and -not (Test-Path $TempadEnvTarget)) {
  Copy-Item $TempadEnvExample $TempadEnvTarget
  Write-Ok "Dibuat template: $TempadEnvTarget"
}

# 5. Verifikasi Build (Next.js static export + Rust cargo check)
if (-not $SkipBuild) {
  Write-Step "5/5 Memverifikasi TypeScript, Next.js static export (`out/`), dan Rust backend..."

  Push-Location $MonitoringDir
  try {
    npx tsc --noEmit
    npm run build
    Write-Ok "Build frontend MONITORING-SAPA-Evo sukses (folder out/ siap)."
  } finally {
    Pop-Location
  }

  Push-Location $TempadDir
  try {
    npx tsc --noEmit
    npm run build
    Write-Ok "Build frontend TemPad-SAPA sukses (folder out/ siap)."
  } finally {
    Pop-Location
  }

  if (Has-Command "cargo") {
    Push-Location (Join-Path $MonitoringDir "backend-rust")
    try {
      cargo check
      Write-Ok "Rust backend (cargo check) sukses tanpa error."
    } finally {
      Pop-Location
    }
  } else {
    Write-Warn "cargo belum terbaca di PATH sesi ini. Buka ulang PowerShell lalu jalankan: cd `"$MonitoringDir\backend-rust`" && cargo build --release"
  }
}

Write-Host "`n================================================================" -ForegroundColor Green
Write-Host " SETUP WINDOWS SELESAI!" -ForegroundColor Green
Write-Host " Lokasi Repo:"
Write-Host "   - HO Monitoring : $MonitoringDir"
Write-Host "   - TemPad SAPA   : $TempadDir"
Write-Host ""
Write-Host " Langkah selanjutnya sebelum menjalankan lokal:"
Write-Host "   1. Isi file rahasia: $BackendEnvTarget"
Write-Host "      (Salin DATABASE_URL pooler port 6543, HO_AUTH_SECRET, TEMPAD_AUTH_SECRET, dll dari Railway atau komputer Mac Anda)"
Write-Host "   2. Untuk menjalankan backend + kedua frontend lokal:"
Write-Host "      cd `"$MonitoringDir\backend-rust`" && cargo run --release"
Write-Host "      -> HO Monitoring : http://localhost:8080"
Write-Host "      -> TemPad-SAPA   : http://localhost:8081"
Write-Host "   3. Jika mengubah Rust backend, sinkronkan ke TemPad-SAPA dengan:"
Write-Host "      cd `"$MonitoringDir`" && .\scripts\sync-rust-backend.ps1"
Write-Host "================================================================" -ForegroundColor Green
