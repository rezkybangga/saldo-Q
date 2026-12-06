Write-Host "Menyiapkan Saldo-Q..." -ForegroundColor Cyan

if (-not (Test-Path ".env")) {
    Copy-Item ".env.example" ".env"
    Write-Host "File .env dibuat dari .env.example" -ForegroundColor Yellow
}

Write-Host "Menjalankan Backend Golang di jendela baru..." -ForegroundColor Green
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$PSScriptRoot'; go mod tidy; go run ./cmd/server"

Write-Host "Menjalankan Frontend Next.js di jendela baru..." -ForegroundColor Green
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$PSScriptRoot\frontend'; if (-not (Test-Path 'node_modules')) { npm install }; npm run dev"
