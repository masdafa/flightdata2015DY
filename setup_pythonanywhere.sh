#!/usr/bin/env bash
# Setup script for PythonAnywhere Free Account (0 credit card, 512 MB disk quota)
set -e

REPO_DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$REPO_DIR"

echo "============================================================"
echo "  FlightPulse 2015 — Setup PythonAnywhere (Gratis)"
echo "============================================================"

# Detect available Python 3 binary (prefer 3.12 / 3.11 / 3.10)
PY_BIN="$(command -v python3.12 || command -v python3.11 || command -v python3.10 || command -v python3)"
echo "[1/4] Menggunakan Python: $PY_BIN ($($PY_BIN --version))"

echo "[2/4] Memasang dependensi ringan (tanpa cache agar hemat kuota 512 MB)..."
$PY_BIN -m pip install --user --no-cache-dir \
    "Django>=5.1,<6.2" \
    "djangorestframework>=3.15" \
    "django-cors-headers>=4.6" \
    "duckdb>=1.1" \
    "fpdf2>=2.8" \
    "whitenoise>=6.8"

# Only install pandas if not already pre-installed globally on PythonAnywhere
if ! $PY_BIN -c "import pandas" 2>/dev/null; then
    echo "      Memasang pandas..."
    $PY_BIN -m pip install --user --no-cache-dir "pandas>=2.2"
else
    echo "      Pandas sudah tersedia bawaan PythonAnywhere (hemat ~120 MB disk!)."
fi

echo "[3/4] Menjalankan migrasi, seed user (dafa & admin), & collectstatic..."
export DJANGO_DEBUG=False
$PY_BIN backend/manage.py migrate --noinput
$PY_BIN backend/manage.py seed_users
$PY_BIN backend/manage.py collectstatic --noinput

echo "[4/4] Selesai! Ringkasan pemakaian disk:"
du -sh "$REPO_DIR" "$HOME/.local" 2>/dev/null || true

echo ""
echo "============================================================"
echo "  LANGKAH TERAKHIR DI TAB 'Web' PYTHONANYWHERE:"
echo "============================================================"
echo "1. Klik 'Add a new web app' -> Manual configuration -> pilih versi Python yang sama."
echo "2. Di bagian 'Code', klik file 'WSGI configuration file' lalu GANTI SEMUA ISINYA dengan:"
echo ""
echo "import os, sys"
echo "path = '$REPO_DIR/backend'"
echo "if path not in sys.path:"
echo "    sys.path.insert(0, path)"
echo "os.environ['DJANGO_SETTINGS_MODULE'] = 'flight_project.settings'"
echo "os.environ['DJANGO_DEBUG'] = 'False'"
echo "os.environ['DUCKDB_MEMORY_LIMIT'] = '200MB'"
echo "os.environ['DUCKDB_THREADS'] = '2'"
echo "from django.core.wsgi import get_wsgi_application"
echo "application = get_wsgi_application()"
echo ""
echo "3. Simpan file WSGI, kembali ke tab Web, lalu klik tombol hijau 'Reload'!"
echo "============================================================"
