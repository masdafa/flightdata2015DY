@echo off
title FlightPulse 2015 - Django + DuckDB Dashboard
echo ============================================================
echo  FlightPulse 2015 - Skenario 31 (Dafa Naufal Yunidar)
echo ============================================================

if not exist "data\flights.duckdb" (
    echo [1/4] Membangun database OLAP DuckDB ^(5,82 juta baris^)...
    ".venv\Scripts\python.exe" backend\manage.py build_olap
)

echo [2/4] Menerapkan migrasi Django...
".venv\Scripts\python.exe" backend\manage.py migrate --noinput

echo [3/4] Memastikan akun login default ^(dafa dan admin^)...
".venv\Scripts\python.exe" backend\manage.py seed_users

echo [4/4] Menjalankan server Django di http://127.0.0.1:8000 ...
echo       Login Mahasiswa : dafa / dafa123
echo       Login Admin     : admin / admin123
".venv\Scripts\python.exe" backend\manage.py runserver 127.0.0.1:8000
