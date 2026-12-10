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
# Stage 2: Django + DuckDB + Pandas Runtime (Render Free 512MB Safe)
# ============================================================
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    DJANGO_DEBUG=False \
    DUCKDB_MEMORY_LIMIT=220MB \
    DUCKDB_THREADS=2 \
    PORT=10000

RUN useradd -m -u 1000 user
WORKDIR /home/user/app

COPY --chown=user:user backend/requirements.txt ./backend/requirements.txt
RUN pip install --no-cache-dir --upgrade pip && \
    pip install --no-cache-dir -r backend/requirements.txt

COPY --chown=user:user backend/ ./backend/
COPY --chown=user:user --from=frontend-builder /build/frontend/dist ./frontend/dist
COPY --chown=user:user entrypoint.sh ./entrypoint.sh

RUN sed -i 's/\r$//' /home/user/app/entrypoint.sh && \
    chmod +x /home/user/app/entrypoint.sh && \
    mkdir -p /home/user/app/data/raw && \
    chown -R user:user /home/user/app

USER user

# Download real 2015 U.S. DOT dataset (5.82M rows) & build DuckDB OLAP + EDA cache during image build
RUN DUCKDB_MEMORY_LIMIT=350MB DUCKDB_THREADS=2 python backend/download_data.py && \
    DUCKDB_MEMORY_LIMIT=350MB DUCKDB_THREADS=2 python backend/manage.py build_olap && \
    python backend/manage.py collectstatic --noinput

EXPOSE 10000

ENTRYPOINT ["/home/user/app/entrypoint.sh"]
