# FlightPulse 2015 — Jalankan Dashboard Keterlambatan Penerbangan (Django + DuckDB + React)
$ErrorActionPreference = "Stop"

Write-Host "============================================================" -ForegroundColor Cyan
Write-Host " FlightPulse 2015 — Skenario 31 (Dafa Naufal Yunidar)" -ForegroundColor Cyan
Write-Host "============================================================" -ForegroundColor Cyan

if (-not (Test-Path "data\flights.duckdb")) {
    Write-Host "[1/4] Membangun database OLAP DuckDB (5,82 juta baris)..." -ForegroundColor Yellow
    & ".\.venv\Scripts\python.exe" backend\manage.py build_olap
}

Write-Host "[2/4] Menerapkan migrasi Django..." -ForegroundColor Yellow
& ".\.venv\Scripts\python.exe" backend\manage.py migrate --noinput

Write-Host "[3/4] Memastikan akun login default (dafa & admin)..." -ForegroundColor Yellow
& ".\.venv\Scripts\python.exe" backend\manage.py seed_users

Write-Host "[4/4] Menjalankan server Django di http://127.0.0.1:8000 ..." -ForegroundColor Green
Write-Host "      Login Mahasiswa : dafa / dafa123" -ForegroundColor Cyan
Write-Host "      Login Admin     : admin / admin123" -ForegroundColor Green
Write-Host "      Django Admin    : http://127.0.0.1:8000/admin/" -ForegroundColor DarkGray
& ".\.venv\Scripts\python.exe" backend\manage.py runserver 127.0.0.1:8000
