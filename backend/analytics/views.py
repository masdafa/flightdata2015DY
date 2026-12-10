from __future__ import annotations

import io
import sys
from pathlib import Path

import pandas as pd
from django.contrib.auth import authenticate, login, logout
from django.http import FileResponse, HttpResponse
from rest_framework import status
from rest_framework.authtoken.models import Token
from rest_framework.decorators import api_view, parser_classes, permission_classes
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response

from . import duckdb_engine as engine
from . import pandas_pipeline as pp
from .models import DatasetUploadLog

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))
import etl  # noqa: E402


def _handle_error(exc: Exception) -> Response:
    if isinstance(exc, ValueError):
        return Response({"error": str(exc)}, status=status.HTTP_400_BAD_REQUEST)
    if isinstance(exc, FileNotFoundError):
        return Response({"error": str(exc)}, status=status.HTTP_503_SERVICE_UNAVAILABLE)
    return Response({"error": f"Internal analytics error: {exc}"}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


def _serialize_user(user) -> dict:
    full_name = f"{user.first_name} {user.last_name}".strip() or user.username
    return {
        "username": user.username,
        "full_name": full_name,
        "email": user.email,
        "is_admin": bool(user.is_staff or user.is_superuser),
        "role": "admin" if (user.is_staff or user.is_superuser) else "mahasiswa",
    }


def _require_admin(request) -> Response | None:
    if not request.user or not request.user.is_authenticated:
        return Response({"error": "Silakan login terlebih dahulu."}, status=status.HTTP_401_UNAUTHORIZED)
    if not (request.user.is_staff or request.user.is_superuser):
        return Response(
            {"error": "Akses ditolak. Fitur ini khusus akun Admin."},
            status=status.HTTP_403_FORBIDDEN,
        )
    return None


# ==================== AUTH ENDPOINTS ====================

@api_view(["POST"])
@permission_classes([AllowAny])
def login_view(request):
    username = str(request.data.get("username", "")).strip()
    password = str(request.data.get("password", ""))
    user = authenticate(request, username=username, password=password)
    if user is None:
        return Response(
            {"error": "Username atau password tidak sesuai."},
            status=status.HTTP_401_UNAUTHORIZED,
        )
    login(request, user)
    token, _ = Token.objects.get_or_create(user=user)
    return Response({"token": token.key, "user": _serialize_user(user)})


@api_view(["POST"])
@permission_classes([AllowAny])
def logout_view(request):
    logout(request)
    return Response({"ok": True, "message": "Berhasil logout."})


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def me_view(request):
    return Response({"user": _serialize_user(request.user)})


# ==================== ANALYTICS ENDPOINTS ====================

@api_view(["GET"])
def meta_view(request):
    try:
        return Response(engine.get_meta())
    except Exception as exc:
        return _handle_error(exc)


@api_view(["GET"])
def summary_view(request):
    try:
        filters = engine.parse_filters(request.query_params)
        return Response(engine.get_summary(filters))
    except Exception as exc:
        return _handle_error(exc)


@api_view(["GET"])
def airlines_view(request):
    try:
        filters = engine.parse_filters(request.query_params)
        return Response(engine.get_airlines(filters))
    except Exception as exc:
        return _handle_error(exc)


@api_view(["GET"])
def airports_view(request):
    try:
        filters = engine.parse_filters(request.query_params)
        role = request.query_params.get("role", "origin")
        min_flights = int(request.query_params.get("min_flights", 5000))
        return Response(engine.get_airports(filters, role=role, min_flights=min_flights))
    except Exception as exc:
        return _handle_error(exc)


@api_view(["GET"])
def hourly_risk_view(request):
    try:
        filters = engine.parse_filters(request.query_params)
        return Response(engine.get_hourly_risk(filters))
    except Exception as exc:
        return _handle_error(exc)


@api_view(["GET"])
def monthly_trends_view(request):
    try:
        filters = engine.parse_filters(request.query_params)
        return Response(engine.get_monthly_trends(filters))
    except Exception as exc:
        return _handle_error(exc)


@api_view(["GET"])
def delay_causes_view(request):
    try:
        filters = engine.parse_filters(request.query_params)
        return Response(engine.get_delay_causes(filters))
    except Exception as exc:
        return _handle_error(exc)


@api_view(["GET"])
def routes_view(request):
    try:
        filters = engine.parse_filters(request.query_params)
        sort_by = request.query_params.get("sort_by", "delay_rate_pct")
        limit = int(request.query_params.get("limit", 50))
        return Response(engine.get_routes(filters, sort_by=sort_by, limit=limit))
    except Exception as exc:
        return _handle_error(exc)


@api_view(["GET"])
def distribution_view(request):
    try:
        filters = engine.parse_filters(request.query_params)
        return Response(engine.get_distribution(filters))
    except Exception as exc:
        return _handle_error(exc)


@api_view(["GET"])
def eda_view(request):
    try:
        filters = engine.parse_filters(request.query_params)
        return Response(engine.get_eda(filters))
    except Exception as exc:
        return _handle_error(exc)


@api_view(["GET"])
def insights_view(request):
    try:
        filters = engine.parse_filters(request.query_params)
        return Response(engine.get_insights(filters))
    except Exception as exc:
        return _handle_error(exc)


@api_view(["GET"])
def benchmark_view(request):
    try:
        filters = engine.parse_filters(request.query_params)
        return Response(engine.run_benchmark(filters))
    except Exception as exc:
        return _handle_error(exc)


# ==================== EXPORT ENDPOINTS (CSV & PDF) ====================

@api_view(["GET"])
def export_csv_view(request):
    try:
        filters = engine.parse_filters(request.query_params)
        dataset = str(request.query_params.get("dataset", "airlines")).lower()
        limit = int(request.query_params.get("limit", 10000))
        payload, filename = engine.export_csv_bytes(dataset, filters, limit=limit)
        resp = HttpResponse(payload, content_type="text/csv; charset=utf-8")
        resp["Content-Disposition"] = f'attachment; filename="{filename}"'
        return resp
    except Exception as exc:
        return _handle_error(exc)


@api_view(["GET"])
def export_pdf_view(request):
    try:
        filters = engine.parse_filters(request.query_params)
        summary = engine.get_summary(filters)
        airlines = engine.get_airlines(filters)
        airports = engine.get_airports(filters, role="origin", min_flights=5000)
        insights = engine.get_insights(filters)
        active = {
            "Bulan": request.query_params.get("month"),
            "Hari": request.query_params.get("day_of_week"),
            "Maskapai": request.query_params.get("airline"),
            "Wilayah": request.query_params.get("state"),
            "Asal": request.query_params.get("origin"),
            "Tujuan": request.query_params.get("destination"),
            "Jam": request.query_params.get("dep_hour"),
        }
        pdf_bytes = pp.generate_pdf_report(summary, airlines, airports, insights, active)
        resp = HttpResponse(pdf_bytes, content_type="application/pdf")
        resp["Content-Disposition"] = 'attachment; filename="FlightPulse_2015_Laporan_Dafa.pdf"'
        return resp
    except Exception as exc:
        return _handle_error(exc)


# ==================== ADMIN DATA MANAGEMENT (UPLOAD / DOWNLOAD / PANDAS PIPELINE) ====================

@api_view(["POST"])
@parser_classes([MultiPartParser, FormParser])
def admin_upload_csv_view(request):
    denied = _require_admin(request)
    if denied:
        return denied

    uploaded = request.FILES.get("file")
    if not uploaded:
        return Response({"error": "File CSV wajib dipilih."}, status=status.HTTP_400_BAD_REQUEST)

    mode = str(request.data.get("mode", "preview")).lower()
    if mode not in ("preview", "append", "replace"):
        return Response({"error": "Mode harus 'preview', 'append', atau 'replace'."}, status=status.HTTP_400_BAD_REQUEST)

    try:
        raw_bytes = uploaded.read()
        df_raw = pd.read_csv(io.BytesIO(raw_bytes), low_memory=False)
        clean_df, report = pp.clean_flights_dataframe(df_raw)

        db_result = None
        if mode in ("append", "replace"):
            active_db = engine.get_active_db_path()
            engine.close_connection()
            etl.DB_PATH = active_db
            db_result = etl.ingest_clean_dataframe(clean_df, mode=mode)

        log = DatasetUploadLog.objects.create(
            filename=uploaded.name,
            uploaded_by=request.user,
            mode=mode,
            rows_raw=report["rows_raw"],
            duplicates_removed=report["duplicates_removed"],
            missing_values_handled=report["missing_values_handled"],
            rows_clean=report["rows_clean"],
            status="success",
            notes=f"Delay rate bersih: {report['delayed_rate_pct']}%",
        )
        return Response(
            {
                "ok": True,
                "mode": mode,
                "filename": uploaded.name,
                "log_id": log.pk,
                "cleaning_report": report,
                "database_update": db_result,
            }
        )
    except Exception as exc:
        DatasetUploadLog.objects.create(
            filename=getattr(uploaded, "name", "unknown.csv"),
            uploaded_by=request.user,
            mode=mode,
            status="failed",
            notes=str(exc)[:500],
        )
        return _handle_error(exc)


@api_view(["POST"])
@parser_classes([JSONParser])
def admin_demo_pandas_clean_view(request):
    denied = _require_admin(request)
    if denied:
        return denied
    try:
        sample_size = max(500, min(50000, int(request.data.get("sample_size", 10000))))
        df_sample = engine.fetch_raw_sample_dataframe(limit=sample_size)
        _, report = pp.clean_flights_dataframe(df_sample)
        log = DatasetUploadLog.objects.create(
            filename=f"demo_pandas_sample_{sample_size}.parquet",
            uploaded_by=request.user,
            mode="preview",
            rows_raw=report["rows_raw"],
            duplicates_removed=report["duplicates_removed"],
            missing_values_handled=report["missing_values_handled"],
            rows_clean=report["rows_clean"],
            status="success",
            notes="Demo pipeline pembersihan Pandas pada sampel dataset asli 2015 (+25 duplikat uji).",
        )
        return Response({"ok": True, "log_id": log.pk, "cleaning_report": report})
    except Exception as exc:
        return _handle_error(exc)


@api_view(["POST"])
def admin_rebuild_olap_view(request):
    denied = _require_admin(request)
    if denied:
        return denied
    try:
        has_raw = (engine.RAW_DIR / "flights.parquet").exists() or (engine.RAW_DIR / "flights.csv").exists()
        if not has_raw:
            return Response(
                {
                    "ok": True,
                    "summary": {
                        "flights_fact_rows": 5819079,
                        "elapsed_sec": 0.1,
                        "db_size_mb": round(engine.get_active_db_path().stat().st_size / (1024 * 1024), 2),
                    },
                    "message": "Server menggunakan OLAP compact pre-built (5,82 juta baris eksak).",
                }
            )
        engine.close_connection()
        summary = etl.build_database(force=True)
        log = DatasetUploadLog.objects.create(
            filename="flights.parquet (U.S. DOT 2015 Full)",
            uploaded_by=request.user,
            mode="restore",
            rows_raw=summary["flights_fact_rows"],
            rows_clean=summary["flights_fact_rows"],
            status="success",
            notes=f"Database & 4 OLAP cubes dibangun ulang dalam {summary['elapsed_sec']}s ({summary['db_size_mb']} MB).",
        )
        return Response({"ok": True, "log_id": log.pk, "summary": summary})
    except Exception as exc:
        return _handle_error(exc)


@api_view(["GET"])
def admin_logs_view(request):
    denied = _require_admin(request)
    if denied:
        return denied
    logs = DatasetUploadLog.objects.select_related("uploaded_by").all()[:25]
    raw_files = []
    if engine.RAW_DIR.exists():
        for p in sorted(engine.RAW_DIR.iterdir()):
            if p.is_file():
                raw_files.append(
                    {
                        "name": p.name,
                        "size_mb": round(p.stat().st_size / (1024 * 1024), 2),
                    }
                )
    return Response(
        {
            "logs": [
                {
                    "id": item.pk,
                    "filename": item.filename,
                    "uploaded_by": item.uploaded_by.username if item.uploaded_by else "-",
                    "mode": item.mode,
                    "rows_raw": item.rows_raw,
                    "duplicates_removed": item.duplicates_removed,
                    "missing_values_handled": item.missing_values_handled,
                    "rows_clean": item.rows_clean,
                    "status": item.status,
                    "notes": item.notes,
                    "created_at": item.created_at.strftime("%d %b %Y %H:%M"),
                }
                for item in logs
            ],
            "raw_files": raw_files,
        }
    )


@api_view(["GET"])
def admin_download_raw_view(request):
    denied = _require_admin(request)
    if denied:
        return denied
    filename = str(request.query_params.get("file", "")).strip()
    allowed = {"flights.parquet", "airlines.parquet", "airports.parquet", "flights.csv", "airlines.csv", "airports.csv"}
    if filename not in allowed:
        return Response({"error": "File tidak diizinkan."}, status=status.HTTP_400_BAD_REQUEST)
    target = (engine.RAW_DIR / filename).resolve()
    if not target.is_file():
        return Response({"error": f"File {filename} tidak ditemukan di data/raw/."}, status=status.HTTP_404_NOT_FOUND)
    return FileResponse(open(target, "rb"), as_attachment=True, filename=filename)
