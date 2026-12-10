#!/usr/bin/env bash
set -e

APP_DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$APP_DIR"

echo "[startup] FlightPulse 2015 — Initializing Django + DuckDB..."

if [ ! -f "$APP_DIR/data/flights.duckdb" ]; then
    echo "[startup] flights.duckdb not found, downloading & building OLAP cubes..."
    python backend/download_data.py
    python backend/manage.py build_olap
fi

python backend/manage.py migrate --noinput
python backend/manage.py seed_users

PORT_BIND="${PORT:-8080}"
WORKERS="${WEB_CONCURRENCY:-1}"
echo "[startup] Launching Gunicorn on 0.0.0.0:${PORT_BIND} (workers=${WORKERS}, threads=4)..."

exec gunicorn \
    --chdir backend \
    flight_project.wsgi:application \
    --bind "0.0.0.0:${PORT_BIND}" \
    --workers "${WORKERS}" \
    --threads 4 \
    --timeout 120 \
    --max-requests 300 \
    --max-requests-jitter 50 \
    --access-logfile - \
    --error-logfile -
