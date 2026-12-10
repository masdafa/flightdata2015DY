# ============================================================
# Stage 1: Build React + Vite + Tailwind + ECharts Frontend
# ============================================================
FROM node:22-alpine AS frontend-builder

WORKDIR /build/frontend
COPY frontend/package.json frontend/package-lock.json* ./
RUN npm ci --no-audit --no-fund || npm install --no-audit --no-fund
COPY frontend/ ./
RUN npm run build

# ============================================================
# Stage 2: Django + DuckDB + Pandas Runtime
# Compatible with WSO2 Choreo (UID 10014, Port 8080), Leapcell, & Render
# ============================================================
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    DJANGO_DEBUG=False \
    DJANGO_SQLITE_PATH=/tmp/django_meta.sqlite3 \
    DUCKDB_MEMORY_LIMIT=220MB \
    DUCKDB_THREADS=2 \
    PORT=8080

# Non-root numeric UID/GID 10014 (required by Choreo security policy 10000-20000)
RUN groupadd -g 10014 choreo && \
    useradd -m -u 10014 -g 10014 choreouser

WORKDIR /home/choreouser/app

COPY --chown=10014:10014 backend/requirements.txt ./backend/requirements.txt
RUN pip install --no-cache-dir --upgrade pip && \
    pip install --no-cache-dir -r backend/requirements.txt

COPY --chown=10014:10014 backend/ ./backend/
COPY --chown=10014:10014 --from=frontend-builder /build/frontend/dist ./frontend/dist
COPY --chown=10014:10014 entrypoint.sh ./entrypoint.sh

RUN sed -i 's/\r$//' /home/choreouser/app/entrypoint.sh && \
    chmod +x /home/choreouser/app/entrypoint.sh && \
    mkdir -p /home/choreouser/app/data/raw && \
    chown -R 10014:10014 /home/choreouser/app

USER 10014

# Download real 2015 U.S. DOT dataset (5.82M rows) & build DuckDB OLAP + EDA cache at build time
RUN DUCKDB_MEMORY_LIMIT=350MB DUCKDB_THREADS=2 python backend/download_data.py && \
    DUCKDB_MEMORY_LIMIT=350MB DUCKDB_THREADS=2 python backend/manage.py build_olap && \
    python backend/manage.py collectstatic --noinput

EXPOSE 8080

ENTRYPOINT ["/home/choreouser/app/entrypoint.sh"]
