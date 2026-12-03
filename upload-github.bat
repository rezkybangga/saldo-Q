@echo off
setlocal
cd /d "%~dp0"

echo === Upload Saldo-Q ke GitHub (rezkybangga@gmail.com) ===

where git >nul 2>&1
if errorlevel 1 (
    echo Git belum terpasang. Mencoba menginstal via winget...
    where winget >nul 2>&1
    if errorlevel 1 (
        echo Winget tidak tersedia. Silakan install Git dari https://git-scm.com/download/win
        pause
        exit /b 1
    )
    winget install --id Git.Git -e --source winget --accept-package-agreements --accept-source-agreements
    set "PATH=%PATH%;C:\Program Files\Git\cmd"
)

where git >nul 2>&1
if errorlevel 1 (
    echo Git masih belum terdeteksi di terminal ini. Tutup lalu buka ulang PowerShell/CMD setelah instalasi Git selesai.
    pause
    exit /b 1
)

if not exist ".git" (
    git init
)

git config user.name "rezkybangga"
git config user.email "rezkybangga@gmail.com"
echo Git identity: rezkybangga ^<rezkybangga@gmail.com^>

git add .
git diff --cached --quiet
if errorlevel 1 (
    git commit -m "Initial commit: Saldo-Q Golang + Svelte + SQL (Vercel & Local ready)"
) else (
    echo Tidak ada perubahan baru untuk di-commit.
)

git branch -M main

git remote get-url origin >nul 2>&1
if errorlevel 1 (
    git remote add origin https://github.com/rezkybangga/saldo-Q.git
) else (
    git remote set-url origin https://github.com/rezkybangga/saldo-Q.git
)

echo Mengunggah ke https://github.com/rezkybangga/saldo-Q.git ...
git push -u origin main

if errorlevel 1 (
    echo.
    echo Push gagal. Jika repo GitHub sudah memiliki README/file awal, jalankan:
    echo   git pull origin main --allow-unrelated-histories
    echo   git push -u origin main
    pause
    exit /b 1
)

echo.
echo SUKSES! Kode Saldo-Q sudah ter-upload ke GitHub.
pause
