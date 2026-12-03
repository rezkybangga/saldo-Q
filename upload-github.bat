@echo off
setlocal
cd /d "%~dp0"

echo === Upload Saldo-Q ke GitHub (rezkybangga@gmail.com) ===

set "PATH=%PATH%;C:\Program Files\Git\cmd;C:\Program Files\Go\bin"

where git >nul 2>&1
if errorlevel 1 (
    echo Git belum terpasang. Menginstal Git via winget...
    winget install --id Git.Git -e --source winget --accept-package-agreements --accept-source-agreements
    set "PATH=%PATH%;C:\Program Files\Git\cmd"
)

where git >nul 2>&1
if errorlevel 1 (
    echo Git masih belum terdeteksi. Tutup lalu buka ulang PowerShell setelah instalasi Git selesai.
    pause
    exit /b 1
)

where go >nul 2>&1
if errorlevel 1 (
    echo Go belum terpasang ^(dibutuhkan untuk membuat file go.sum bagi Vercel^). Menginstal Go via winget...
    winget install --id GoLang.Go -e --source winget --accept-package-agreements --accept-source-agreements
    set "PATH=%PATH%;C:\Program Files\Go\bin"
)

where go >nul 2>&1
if errorlevel 1 (
    echo Go masih belum terdeteksi di terminal ini. Tutup lalu buka ulang PowerShell lalu jalankan .\upload-github.bat lagi.
    pause
    exit /b 1
)

echo Menjalankan go mod tidy untuk membuat/memperbarui go.sum...
go mod tidy
if errorlevel 1 (
    echo Gagal menjalankan go mod tidy. Pastikan koneksi internet aktif.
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
    git commit -m "chore: generate go.sum and update Vercel config"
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
    echo Push gagal. Jika repo GitHub sudah memiliki commit yang berbeda, jalankan:
    echo   git pull origin main --allow-unrelated-histories
    echo   git push -u origin main
    pause
    exit /b 1
)

echo.
echo SUKSES! go.sum dan seluruh kode Saldo-Q sudah ter-upload ke GitHub.
echo Vercel akan otomatis memulai deployment baru.
pause
