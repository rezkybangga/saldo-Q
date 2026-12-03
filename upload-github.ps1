param(
    [string]$RepoUrl = "https://github.com/rezkybangga/saldo-Q.git"
)

$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot

Write-Host "=== Upload Saldo-Q ke GitHub (rezkybangga@gmail.com) ===" -ForegroundColor Cyan

# Refresh PATH in case Git was just installed
$env:Path = [System.Environment]::GetEnvironmentVariable("Path", "Machine") + ";" + [System.Environment]::GetEnvironmentVariable("Path", "User")

if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
    Write-Host "Git belum terpasang di PATH." -ForegroundColor Yellow
    if (Get-Command winget -ErrorAction SilentlyContinue) {
        $ans = Read-Host "Apakah ingin menginstal Git sekarang via winget? (y/n)"
        if ($ans -eq "y" -or $ans -eq "Y") {
            winget install --id Git.Git -e --source winget --accept-package-agreements --accept-source-agreements
            $env:Path = [System.Environment]::GetEnvironmentVariable("Path", "Machine") + ";" + [System.Environment]::GetEnvironmentVariable("Path", "User")
        }
    }
}

if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
    Write-Host "Silakan install Git terlebih dahulu dari https://git-scm.com/download/win lalu jalankan ulang script ini." -ForegroundColor Red
    exit 1
}

if (-not (Test-Path ".git")) {
    git init
}

git config user.name "rezkybangga"
git config user.email "rezkybangga@gmail.com"
Write-Host "Git identity diatur ke: rezkybangga <rezkybangga@gmail.com>" -ForegroundColor Green

git add .
$status = git status --porcelain
if ($status) {
    git commit -m "Initial commit: Saldo-Q Golang + Svelte + SQL (Vercel & Local ready)"
} else {
    Write-Host "Tidak ada perubahan baru untuk di-commit." -ForegroundColor Yellow
}

git branch -M main

if ([string]::IsNullOrWhiteSpace($RepoUrl)) {
    $existingRemote = ""
    try { $existingRemote = git remote get-url origin 2>$null } catch {}
    if ($existingRemote) {
        $RepoUrl = $existingRemote
    } else {
        Write-Host ""
        Write-Host "Buat repository baru dulu di https://github.com/new (tanpa README/gitignore)" -ForegroundColor Yellow
        $RepoUrl = Read-Host "Tempel URL repository GitHub Anda (contoh: https://github.com/rezkybangga/saldo-q.git)"
    }
}

if ([string]::IsNullOrWhiteSpace($RepoUrl)) {
    Write-Host "URL repository kosong. Dibatalkan." -ForegroundColor Red
    exit 1
}

$hasOrigin = $false
try { $null = git remote get-url origin 2>$null; $hasOrigin = $true } catch {}
if ($hasOrigin) {
    git remote set-url origin $RepoUrl
} else {
    git remote add origin $RepoUrl
}

Write-Host "Mengunggah ke GitHub ($RepoUrl)..." -ForegroundColor Cyan
git push -u origin main

Write-Host ""
Write-Host "SUKSES! Kode Saldo-Q sudah berada di GitHub." -ForegroundColor Green
Write-Host "Langkah selanjutnya untuk Vercel: buka https://vercel.com/new -> Import repository ini." -ForegroundColor Cyan
