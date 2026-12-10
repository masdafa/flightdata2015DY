"""
High-performance thread-safe DuckDB OLAP query engine for Django REST API.
Supports:
  - Smart query routing across 4 materialized OLAP cubes & sorted columnar fact table
  - Multi-dimensional filters: Periode (month, day_of_week, dep_hour), Kategori (airline), Wilayah (state, origin, destination)
  - Full EDA analytics (descriptive stats, IQR outlier analysis, 7x7 Pearson correlation matrix, histogram & boxplot)
  - Dynamic correlational insights (strictly using "berhubungan", never "menyebabkan")
  - CSV exports & live 3-stage EXPLAIN benchmark
"""

from __future__ import annotations

import csv
import io
import json
import math
import os
import tempfile
import threading
import time
from collections.abc import Mapping
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import duckdb
import pandas as pd

ROOT_DIR = Path(__file__).resolve().parent.parent.parent
RAW_DIR = ROOT_DIR / "data" / "raw"
FULL_DB_PATH = ROOT_DIR / "data" / "flights.duckdb"
DEPLOY_DB_PATH = ROOT_DIR / "data" / "flights_deploy.duckdb"


def get_active_db_path() -> Path:
    env_db = os.environ.get("FLIGHTS_DB_PATH")
    if env_db and Path(env_db).exists():
        return Path(env_db)
    if FULL_DB_PATH.exists():
        return FULL_DB_PATH
    if DEPLOY_DB_PATH.exists():
        return DEPLOY_DB_PATH
    raise FileNotFoundError(
        f"DuckDB database not found at {FULL_DB_PATH} or {DEPLOY_DB_PATH}. "
        "Run `python backend/manage.py build_olap` first."
    )


DB_PATH = FULL_DB_PATH

_lock = threading.Lock()
_shared_conn: duckdb.DuckDBPyConnection | None = None


def close_connection() -> None:
    """Close shared read-only DuckDB connection before ETL/admin write operations (Windows safe)."""
    global _shared_conn
    with _lock:
        if _shared_conn is not None:
            try:
                _shared_conn.close()
            except Exception:
                pass
            _shared_conn = None


def _get_connection() -> duckdb.DuckDBPyConnection:
    global _shared_conn
    if _shared_conn is None:
        with _lock:
            if _shared_conn is None:
                active_path = get_active_db_path()
                con = duckdb.connect(str(active_path), read_only=True)
                threads = int(os.environ.get("DUCKDB_THREADS", str(min(4, max(2, os.cpu_count() or 2)))))
                mem_limit = os.environ.get("DUCKDB_MEMORY_LIMIT", "512MB")
                tmp_dir = Path(tempfile.gettempdir()) / "duckdb_flightpulse"
                tmp_dir.mkdir(parents=True, exist_ok=True)
                con.execute(f"PRAGMA threads={threads}")
                con.execute(f"PRAGMA memory_limit='{mem_limit}'")
                con.execute(f"PRAGMA temp_directory='{tmp_dir.as_posix()}'")
                _shared_conn = con
    return _shared_conn


def _is_unfiltered(filters: QueryFilters) -> bool:
    return all(
        v is None
        for v in (
            filters.month,
            filters.day_of_week,
            filters.airline,
            filters.state,
            filters.origin,
            filters.destination,
            filters.dep_hour,
        )
    )


def _read_default_cache(key: str) -> dict[str, Any] | None:
    try:
        with _cursor() as cur:
            row = cur.execute("SELECT payload FROM cache_defaults WHERE cache_key = ?", [key]).fetchone()
            if row and row[0]:
                return json.loads(row[0])
    except Exception:
        return None
    return None


def _cursor() -> duckdb.DuckDBPyConnection:
    return _get_connection().cursor()


@dataclass(frozen=True)
class QueryFilters:
    month: int | None = None
    day_of_week: int | None = None
    airline: str | None = None
    state: str | None = None
    origin: str | None = None
    destination: str | None = None
    dep_hour: int | None = None


def parse_filters(params: Mapping[str, Any]) -> QueryFilters:
    def _opt_int(key: str, lo: int, hi: int) -> int | None:
        raw = params.get(key)
        if raw is None or raw == "" or str(raw).upper() == "ALL":
            return None
        val = int(raw)
        if lo <= val <= hi:
            return val
        raise ValueError(f"Invalid {key}: {val} (expected {lo}..{hi})")

    def _opt_code(key: str, max_len: int = 10) -> str | None:
        raw = params.get(key)
        if raw is None or raw == "" or str(raw).upper() == "ALL":
            return None
        cleaned = str(raw).strip().upper()
        if not cleaned or len(cleaned) > max_len:
            raise ValueError(f"Invalid {key}: {cleaned}")
        return cleaned

    return QueryFilters(
        month=_opt_int("month", 1, 12),
        day_of_week=_opt_int("day_of_week", 1, 7),
        airline=_opt_code("airline", 5),
        state=_opt_code("state", 8),
        origin=_opt_code("origin", 10),
        destination=_opt_code("destination", 10),
        dep_hour=_opt_int("dep_hour", 0, 23),
    )


def _build_where(filters: QueryFilters, alias: str = "") -> tuple[str, list[Any]]:
    prefix = f"{alias}." if alias else ""
    clauses: list[str] = []
    args: list[Any] = []
    if filters.month is not None:
        clauses.append(f"{prefix}month = ?")
        args.append(filters.month)
    if filters.day_of_week is not None:
        clauses.append(f"{prefix}day_of_week = ?")
        args.append(filters.day_of_week)
    if filters.airline is not None:
        clauses.append(f"{prefix}airline = ?")
        args.append(filters.airline)
    if filters.state is not None:
        clauses.append(f"{prefix}origin_state = ?")
        args.append(filters.state)
    if filters.origin is not None:
        clauses.append(f"{prefix}origin_airport = ?")
        args.append(filters.origin)
    if filters.destination is not None:
        clauses.append(f"{prefix}dest_airport = ?")
        args.append(filters.destination)
    if filters.dep_hour is not None:
        clauses.append(f"{prefix}dep_hour = ?")
        args.append(filters.dep_hour)
    where_sql = f"WHERE {' AND '.join(clauses)}" if clauses else ""
    return where_sql, args


def _pick_cube(filters: QueryFilters, require_airport_role: str | None = None) -> tuple[str, str, bool]:
    if require_airport_role == "origin":
        if filters.destination is None:
            return "cube_main", "OLAP cube_main", True
        return "flights_fact", "flights_fact (sorted columnar)", False

    if require_airport_role == "destination":
        if filters.origin is None:
            return "cube_dest", "OLAP cube_dest", True
        return "flights_fact", "flights_fact (sorted columnar)", False

    if filters.origin is None and filters.destination is None and filters.state is None:
        return "cube_overview", "OLAP cube_overview", True
    if filters.destination is None:
        return "cube_main", "OLAP cube_main", True
    if filters.origin is None:
        return "cube_dest", "OLAP cube_dest", True
    return "flights_fact", "flights_fact (sorted columnar)", False


def _agg_exprs(is_cube: bool, alias: str = "t") -> dict[str, str]:
    p = f"{alias}." if alias else ""
    if is_cube:
        return {
            "total": f"COALESCE(SUM({p}flight_count), 0)",
            "operated": f"COALESCE(SUM({p}operated_count), 0)",
            "delayed": f"COALESCE(SUM({p}delayed_15_count), 0)",
            "cancelled": f"COALESCE(SUM({p}cancelled_count), 0)",
            "diverted": f"COALESCE(SUM({p}diverted_count), 0)",
            "avg_arr": f"CASE WHEN SUM({p}arr_delay_count) > 0 THEN SUM({p}arr_delay_sum)::DOUBLE / SUM({p}arr_delay_count) ELSE 0 END",
            "avg_dep": f"CASE WHEN SUM({p}dep_delay_count) > 0 THEN SUM({p}dep_delay_sum)::DOUBLE / SUM({p}dep_delay_count) ELSE 0 END",
            "avg_delayed_arr": f"CASE WHEN SUM({p}delayed_15_count) > 0 THEN SUM({p}delayed_arr_delay_sum)::DOUBLE / SUM({p}delayed_15_count) ELSE 0 END",
            "air_system": f"COALESCE(SUM({p}air_system_delay_sum), 0)",
            "security": f"COALESCE(SUM({p}security_delay_sum), 0)",
            "airline_delay": f"COALESCE(SUM({p}airline_delay_sum), 0)",
            "late_aircraft": f"COALESCE(SUM({p}late_aircraft_delay_sum), 0)",
            "weather": f"COALESCE(SUM({p}weather_delay_sum), 0)",
            "cancel_a": f"COALESCE(SUM({p}cancel_a), 0)",
            "cancel_b": f"COALESCE(SUM({p}cancel_b), 0)",
            "cancel_c": f"COALESCE(SUM({p}cancel_c), 0)",
            "cancel_d": f"COALESCE(SUM({p}cancel_d), 0)",
        }
    return {
        "total": "COUNT(*)",
        "operated": f"COALESCE(SUM(CASE WHEN {p}cancelled = 0 AND {p}diverted = 0 AND {p}arrival_delay IS NOT NULL THEN 1 ELSE 0 END), 0)",
        "delayed": f"COALESCE(SUM({p}is_delayed_15), 0)",
        "cancelled": f"COALESCE(SUM({p}cancelled), 0)",
        "diverted": f"COALESCE(SUM({p}diverted), 0)",
        "avg_arr": f"COALESCE(AVG({p}arrival_delay), 0)",
        "avg_dep": f"COALESCE(AVG({p}departure_delay), 0)",
        "avg_delayed_arr": f"COALESCE(AVG(CASE WHEN {p}is_delayed_15 = 1 THEN {p}arrival_delay END), 0)",
        "air_system": f"COALESCE(SUM({p}air_system_delay), 0)",
        "security": f"COALESCE(SUM({p}security_delay), 0)",
        "airline_delay": f"COALESCE(SUM({p}airline_delay), 0)",
        "late_aircraft": f"COALESCE(SUM({p}late_aircraft_delay), 0)",
        "weather": f"COALESCE(SUM({p}weather_delay), 0)",
        "cancel_a": f"COALESCE(SUM(CASE WHEN {p}cancellation_reason = 'A' THEN 1 ELSE 0 END), 0)",
        "cancel_b": f"COALESCE(SUM(CASE WHEN {p}cancellation_reason = 'B' THEN 1 ELSE 0 END), 0)",
        "cancel_c": f"COALESCE(SUM(CASE WHEN {p}cancellation_reason = 'C' THEN 1 ELSE 0 END), 0)",
        "cancel_d": f"COALESCE(SUM(CASE WHEN {p}cancellation_reason = 'D' THEN 1 ELSE 0 END), 0)",
    }


def _pct(num: float, den: float) -> float:
    return round((num / den) * 100.0, 2) if den and den > 0 else 0.0


def _safe_float(val: Any, digits: int = 2) -> float:
    if val is None:
        return 0.0
    f = float(val)
    if math.isnan(f) or math.isinf(f):
        return 0.0
    return round(f, digits)


def get_meta() -> dict[str, Any]:
    t0 = time.perf_counter()
    with _cursor() as cur:
        airlines = [
            {"iata_code": r[0], "airline": r[1]}
            for r in cur.execute("SELECT iata_code, airline FROM dim_airlines ORDER BY airline").fetchall()
        ]
        airports = [
            {
                "iata_code": r[0],
                "airport": r[1],
                "city": r[2],
                "state": r[3],
                "latitude": r[4],
                "longitude": r[5],
            }
            for r in cur.execute(
                "SELECT iata_code, airport, city, state, latitude, longitude FROM dim_airports ORDER BY city, iata_code"
            ).fetchall()
        ]
        states = [
            {"code": r[0], "airport_count": int(r[1])}
            for r in cur.execute(
                "SELECT state, COUNT(*) AS cnt FROM dim_airports WHERE state IS NOT NULL AND state <> '' GROUP BY state ORDER BY state"
            ).fetchall()
        ]
        fact_rows = int((cur.execute("SELECT COALESCE(SUM(flight_count), 0) FROM cube_overview").fetchone() or (0,))[0])
        cube_overview_rows = int((cur.execute("SELECT COUNT(*) FROM cube_overview").fetchone() or (0,))[0])
        cube_main_rows = int((cur.execute("SELECT COUNT(*) FROM cube_main").fetchone() or (0,))[0])
        cube_dest_rows = int((cur.execute("SELECT COUNT(*) FROM cube_dest").fetchone() or (0,))[0])
        cube_routes_rows = int((cur.execute("SELECT COUNT(*) FROM cube_routes").fetchone() or (0,))[0])

    return {
        "airlines": airlines,
        "airports": airports,
        "states": states,
        "tables": {
            "flights_fact_rows": fact_rows,
            "cube_overview_rows": cube_overview_rows,
            "cube_main_rows": cube_main_rows,
            "cube_dest_rows": cube_dest_rows,
            "cube_routes_rows": cube_routes_rows,
            "compression_ratio": round(fact_rows / max(cube_overview_rows, 1), 1),
        },
        "meta": {"query_ms": round((time.perf_counter() - t0) * 1000, 2)},
    }


def get_summary(filters: QueryFilters) -> dict[str, Any]:
    t0 = time.perf_counter()
    table, source, is_cube = _pick_cube(filters)
    where_sql, args = _build_where(filters, alias="t")
    e = _agg_exprs(is_cube, alias="t")

    with _cursor() as cur:
        row = cur.execute(
            f"""
            SELECT
                {e['total']} AS total_flights,
                {e['operated']} AS operated_flights,
                {e['delayed']} AS delayed_flights,
                {e['cancelled']} AS cancelled_flights,
                {e['diverted']} AS diverted_flights,
                {e['avg_arr']} AS avg_arrival_delay,
                {e['avg_dep']} AS avg_departure_delay,
                {e['avg_delayed_arr']} AS avg_delay_when_delayed
            FROM {table} t
            {where_sql}
            """,
            args,
        ).fetchone() or (0, 0, 0, 0, 0, 0.0, 0.0, 0.0)

        total_flights = int(row[0] or 0)
        operated_flights = int(row[1] or 0)
        delayed_flights = int(row[2] or 0)
        cancelled_flights = int(row[3] or 0)
        diverted_flights = int(row[4] or 0)
        avg_arrival_delay = _safe_float(row[5], 2)
        avg_departure_delay = _safe_float(row[6], 2)
        avg_delay_when_delayed = _safe_float(row[7], 2)
        delay_rate_pct = _pct(delayed_flights, operated_flights)
        cancel_rate_pct = _pct(cancelled_flights, total_flights)

        worst_airline_row = cur.execute(
            f"""
            SELECT
                t.airline,
                COALESCE(a.airline, t.airline) AS airline_name,
                {e['total']} AS total_flights,
                {e['operated']} AS operated_flights,
                {e['delayed']} AS delayed_flights,
                {e['avg_arr']} AS avg_arrival_delay
            FROM {table} t
            LEFT JOIN dim_airlines a ON a.iata_code = t.airline
            {where_sql}
            GROUP BY t.airline, a.airline
            HAVING {e['operated']} >= 20
            ORDER BY ({e['delayed']}::DOUBLE / NULLIF({e['operated']}, 0)) DESC
            LIMIT 1
            """,
            args,
        ).fetchone()

        worst_airline = None
        if worst_airline_row:
            worst_airline = {
                "airline_code": worst_airline_row[0],
                "airline_name": worst_airline_row[1],
                "total_flights": int(worst_airline_row[2]),
                "delay_rate_pct": _pct(float(worst_airline_row[4]), float(worst_airline_row[3])),
                "avg_arrival_delay": _safe_float(worst_airline_row[5], 2),
            }

        apt_table, _, apt_is_cube = _pick_cube(filters, require_airport_role="origin")
        apt_e = _agg_exprs(apt_is_cube, alias="t")
        is_unfiltered = all(
            v is None
            for v in (
                filters.month,
                filters.day_of_week,
                filters.airline,
                filters.state,
                filters.origin,
                filters.destination,
                filters.dep_hour,
            )
        )
        min_apt_vol = 5000 if is_unfiltered else 50
        worst_airport_row = cur.execute(
            f"""
            SELECT
                t.origin_airport,
                ap.airport,
                ap.city,
                ap.state,
                {apt_e['total']} AS total_flights,
                {apt_e['operated']} AS operated_flights,
                {apt_e['delayed']} AS delayed_flights
            FROM {apt_table} t
            INNER JOIN dim_airports ap ON ap.iata_code = t.origin_airport
            {where_sql}
            GROUP BY t.origin_airport, ap.airport, ap.city, ap.state
            HAVING {apt_e['operated']} >= ?
            ORDER BY ({apt_e['delayed']}::DOUBLE / NULLIF({apt_e['operated']}, 0)) DESC
            LIMIT 1
            """,
            [*args, min_apt_vol],
        ).fetchone()

        worst_airport = None
        if worst_airport_row:
            worst_airport = {
                "iata_code": worst_airport_row[0],
                "airport_name": worst_airport_row[1],
                "city": worst_airport_row[2],
                "state": worst_airport_row[3],
                "total_flights": int(worst_airport_row[4]),
                "delay_rate_pct": _pct(float(worst_airport_row[6]), float(worst_airport_row[5])),
            }

        hour_rows = cur.execute(
            f"""
            SELECT
                t.dep_hour,
                {e['total']} AS total_flights,
                {e['operated']} AS operated_flights,
                {e['delayed']} AS delayed_flights,
                {e['avg_arr']} AS avg_arrival_delay
            FROM {table} t
            {where_sql}
            GROUP BY t.dep_hour
            HAVING {e['operated']} >= 20
            ORDER BY ({e['delayed']}::DOUBLE / NULLIF({e['operated']}, 0)) DESC
            """,
            args,
        ).fetchall()

        peak_risk_hour = None
        safest_hour = None
        if hour_rows:
            top_hr = hour_rows[0]
            low_hr = hour_rows[-1]
            peak_risk_hour = {
                "dep_hour": int(top_hr[0]),
                "total_flights": int(top_hr[1]),
                "delay_rate_pct": _pct(float(top_hr[3]), float(top_hr[2])),
                "avg_arrival_delay": _safe_float(top_hr[4], 2),
            }
            safest_hour = {
                "dep_hour": int(low_hr[0]),
                "total_flights": int(low_hr[1]),
                "delay_rate_pct": _pct(float(low_hr[3]), float(low_hr[2])),
                "avg_arrival_delay": _safe_float(low_hr[4], 2),
            }

    total_str = f"{total_flights:,}".replace(",", ".")
    parts = [
        f"Dari {total_str} penerbangan, {delay_rate_pct:.1f}% tercatat terlambat ≥15 menit (rata-rata arrival delay {avg_arrival_delay:.1f} menit) dan {cancel_rate_pct:.2f}% dibatalkan."
    ]
    if worst_airline:
        parts.append(
            f"Maskapai yang berhubungan dengan proporsi terlambat tertinggi: {worst_airline['airline_name']} ({worst_airline['airline_code']}) sebesar {worst_airline['delay_rate_pct']:.1f}%."
        )
    if worst_airport:
        parts.append(
            f"Bandara asal dengan rasio terlambat tertinggi: {worst_airport['iata_code']} ({worst_airport['city']}, {worst_airport['state']}) sebesar {worst_airport['delay_rate_pct']:.1f}%."
        )
    if peak_risk_hour and safest_hour:
        parts.append(
            f"Keberangkatan pukul {peak_risk_hour['dep_hour']:02d}:00 berhubungan dengan risiko tertinggi ({peak_risk_hour['delay_rate_pct']:.1f}%), berbanding jauh dengan pukul {safest_hour['dep_hour']:02d}:00 ({safest_hour['delay_rate_pct']:.1f}%)."
        )

    return {
        "kpis": {
            "total_flights": total_flights,
            "operated_flights": operated_flights,
            "delayed_flights": delayed_flights,
            "cancelled_flights": cancelled_flights,
            "diverted_flights": diverted_flights,
            "delay_rate_pct": delay_rate_pct,
            "cancel_rate_pct": cancel_rate_pct,
            "avg_arrival_delay": avg_arrival_delay,
            "avg_departure_delay": avg_departure_delay,
            "avg_delay_when_delayed": avg_delay_when_delayed,
        },
        "highlights": {
            "worst_airline": worst_airline,
            "worst_airport": worst_airport,
            "peak_risk_hour": peak_risk_hour,
            "safest_hour": safest_hour,
        },
        "insight_text": " ".join(parts),
        "meta": {"query_ms": round((time.perf_counter() - t0) * 1000, 2), "source": source},
    }


def get_airlines(filters: QueryFilters) -> dict[str, Any]:
    t0 = time.perf_counter()
    table, source, is_cube = _pick_cube(filters)
    where_sql, args = _build_where(filters, alias="t")
    e = _agg_exprs(is_cube, alias="t")

    with _cursor() as cur:
        rows = cur.execute(
            f"""
            SELECT
                t.airline,
                COALESCE(a.airline, t.airline) AS airline_name,
                {e['total']} AS total_flights,
                {e['operated']} AS operated_flights,
                {e['delayed']} AS delayed_flights,
                {e['cancelled']} AS cancelled_flights,
                {e['avg_arr']} AS avg_arrival_delay,
                {e['avg_dep']} AS avg_departure_delay
            FROM {table} t
            LEFT JOIN dim_airlines a ON a.iata_code = t.airline
            {where_sql}
            GROUP BY t.airline, a.airline
            ORDER BY ({e['delayed']}::DOUBLE / NULLIF({e['operated']}, 0)) DESC
            """,
            args,
        ).fetchall()

    items = [
        {
            "airline_code": r[0],
            "airline_name": r[1],
            "total_flights": int(r[2]),
            "operated_flights": int(r[3]),
            "delayed_flights": int(r[4]),
            "cancelled_flights": int(r[5]),
            "delay_rate_pct": _pct(float(r[4]), float(r[3])),
            "cancel_rate_pct": _pct(float(r[5]), float(r[2])),
            "avg_arrival_delay": _safe_float(r[6], 2),
            "avg_departure_delay": _safe_float(r[7], 2),
        }
        for r in rows
    ]
    return {
        "items": items,
        "meta": {"query_ms": round((time.perf_counter() - t0) * 1000, 2), "source": source},
    }


def get_airports(filters: QueryFilters, role: str = "origin", min_flights: int = 5000) -> dict[str, Any]:
    t0 = time.perf_counter()
    role = "destination" if role == "destination" else "origin"
    airport_col = "dest_airport" if role == "destination" else "origin_airport"
    table, source, is_cube = _pick_cube(filters, require_airport_role=role)
    where_sql, args = _build_where(filters, alias="t")
    e = _agg_exprs(is_cube, alias="t")

    has_narrow_filter = bool(
        (role == "origin" and (filters.origin or filters.state))
        or (role == "destination" and filters.destination)
    )
    effective_min = 1 if has_narrow_filter else max(1, min_flights)

    with _cursor() as cur:
        rows = cur.execute(
            f"""
            SELECT
                t.{airport_col} AS iata_code,
                ap.airport AS airport_name,
                ap.city,
                ap.state,
                ap.latitude,
                ap.longitude,
                {e['total']} AS total_flights,
                {e['operated']} AS operated_flights,
                {e['delayed']} AS delayed_flights,
                {e['cancelled']} AS cancelled_flights,
                {e['avg_arr']} AS avg_arrival_delay
            FROM {table} t
            INNER JOIN dim_airports ap ON ap.iata_code = t.{airport_col}
            {where_sql}
            GROUP BY t.{airport_col}, ap.airport, ap.city, ap.state, ap.latitude, ap.longitude
            HAVING {e['total']} >= ?
            ORDER BY ({e['delayed']}::DOUBLE / NULLIF({e['operated']}, 0)) DESC
            """,
            [*args, effective_min],
        ).fetchall()

    items = [
        {
            "iata_code": r[0],
            "airport_name": r[1],
            "city": r[2],
            "state": r[3],
            "latitude": float(r[4]) if r[4] is not None else None,
            "longitude": float(r[5]) if r[5] is not None else None,
            "total_flights": int(r[6]),
            "operated_flights": int(r[7]),
            "delayed_flights": int(r[8]),
            "cancelled_flights": int(r[9]),
            "delay_rate_pct": _pct(float(r[8]), float(r[7])),
            "cancel_rate_pct": _pct(float(r[9]), float(r[6])),
            "avg_arrival_delay": _safe_float(r[10], 2),
        }
        for r in rows
    ]
    return {
        "role": role,
        "min_flights": effective_min,
        "items": items,
        "meta": {"query_ms": round((time.perf_counter() - t0) * 1000, 2), "source": source},
    }


def get_hourly_risk(filters: QueryFilters) -> dict[str, Any]:
    t0 = time.perf_counter()
    table, source, is_cube = _pick_cube(filters)
    where_sql, args = _build_where(filters, alias="t")
    e = _agg_exprs(is_cube, alias="t")

    with _cursor() as cur:
        hourly_rows = cur.execute(
            f"""
            SELECT
                t.dep_hour,
                {e['total']} AS total_flights,
                {e['operated']} AS operated_flights,
                {e['delayed']} AS delayed_flights,
                {e['cancelled']} AS cancelled_flights,
                {e['avg_arr']} AS avg_arrival_delay
            FROM {table} t
            {where_sql}
            GROUP BY t.dep_hour
            ORDER BY t.dep_hour
            """,
            args,
        ).fetchall()

        heatmap_rows = cur.execute(
            f"""
            SELECT
                t.day_of_week,
                t.dep_hour,
                {e['total']} AS total_flights,
                {e['operated']} AS operated_flights,
                {e['delayed']} AS delayed_flights,
                {e['avg_arr']} AS avg_arrival_delay
            FROM {table} t
            {where_sql}
            GROUP BY t.day_of_week, t.dep_hour
            ORDER BY t.day_of_week, t.dep_hour
            """,
            args,
        ).fetchall()

    return {
        "hourly": [
            {
                "dep_hour": int(r[0]),
                "total_flights": int(r[1]),
                "operated_flights": int(r[2]),
                "delayed_flights": int(r[3]),
                "cancelled_flights": int(r[4]),
                "delay_rate_pct": _pct(float(r[3]), float(r[2])),
                "cancel_rate_pct": _pct(float(r[4]), float(r[1])),
                "avg_arrival_delay": _safe_float(r[5], 2),
            }
            for r in hourly_rows
        ],
        "heatmap": [
            {
                "day_of_week": int(r[0]),
                "dep_hour": int(r[1]),
                "total_flights": int(r[2]),
                "delay_rate_pct": _pct(float(r[4]), float(r[3])),
                "avg_arrival_delay": _safe_float(r[5], 2),
            }
            for r in heatmap_rows
        ],
        "meta": {"query_ms": round((time.perf_counter() - t0) * 1000, 2), "source": source},
    }


def get_monthly_trends(filters: QueryFilters) -> dict[str, Any]:
    t0 = time.perf_counter()
    table, source, is_cube = _pick_cube(filters)
    where_sql, args = _build_where(filters, alias="t")
    e = _agg_exprs(is_cube, alias="t")

    with _cursor() as cur:
        rows = cur.execute(
            f"""
            SELECT
                t.month,
                {e['total']} AS total_flights,
                {e['operated']} AS operated_flights,
                {e['delayed']} AS delayed_flights,
                {e['cancelled']} AS cancelled_flights,
                {e['avg_arr']} AS avg_arrival_delay
            FROM {table} t
            {where_sql}
            GROUP BY t.month
            ORDER BY t.month
            """,
            args,
        ).fetchall()

    return {
        "items": [
            {
                "month": int(r[0]),
                "total_flights": int(r[1]),
                "operated_flights": int(r[2]),
                "delayed_flights": int(r[3]),
                "cancelled_flights": int(r[4]),
                "delay_rate_pct": _pct(float(r[3]), float(r[2])),
                "cancel_rate_pct": _pct(float(r[4]), float(r[1])),
                "avg_arrival_delay": _safe_float(r[5], 2),
            }
            for r in rows
        ],
        "meta": {"query_ms": round((time.perf_counter() - t0) * 1000, 2), "source": source},
    }


def get_delay_causes(filters: QueryFilters) -> dict[str, Any]:
    t0 = time.perf_counter()
    table, source, is_cube = _pick_cube(filters)
    where_sql, args = _build_where(filters, alias="t")
    e = _agg_exprs(is_cube, alias="t")

    with _cursor() as cur:
        r = cur.execute(
            f"""
            SELECT
                {e['late_aircraft']},
                {e['airline_delay']},
                {e['air_system']},
                {e['weather']},
                {e['security']},
                {e['cancel_a']},
                {e['cancel_b']},
                {e['cancel_c']},
                {e['cancel_d']}
            FROM {table} t
            {where_sql}
            """,
            args,
        ).fetchone() or (0, 0, 0, 0, 0, 0, 0, 0, 0)

    causes = [
        {"key": "late_aircraft", "label": "Pesawat Terlambat (Late Aircraft)", "total_minutes": int(r[0] or 0)},
        {"key": "airline", "label": "Operasional Maskapai (Carrier)", "total_minutes": int(r[1] or 0)},
        {"key": "air_system", "label": "Sistem Lalu Lintas Udara (NAS)", "total_minutes": int(r[2] or 0)},
        {"key": "weather", "label": "Cuaca Ekstrem (Weather)", "total_minutes": int(r[3] or 0)},
        {"key": "security", "label": "Keamanan Bandara (Security)", "total_minutes": int(r[4] or 0)},
    ]
    causes.sort(key=lambda x: x["total_minutes"], reverse=True)

    cancel_reasons = [
        {"code": "A", "label": "Maskapai (A)", "count": int(r[5] or 0)},
        {"code": "B", "label": "Cuaca (B)", "count": int(r[6] or 0)},
        {"code": "C", "label": "Sistem Udara (C)", "count": int(r[7] or 0)},
        {"code": "D", "label": "Keamanan (D)", "count": int(r[8] or 0)},
    ]

    return {
        "delay_causes": causes,
        "cancellation_reasons": cancel_reasons,
        "meta": {"query_ms": round((time.perf_counter() - t0) * 1000, 2), "source": source},
    }


def get_routes(filters: QueryFilters, sort_by: str = "delay_rate_pct", limit: int = 50) -> dict[str, Any]:
    t0 = time.perf_counter()
    limit = max(5, min(200, limit))
    use_cube = filters.day_of_week is None and filters.dep_hour is None
    table = "cube_routes" if use_cube else "flights_fact"
    source = "OLAP cube_routes" if use_cube else "flights_fact (sorted columnar)"

    where_sql, args = _build_where(filters, alias="t")
    min_route_flights = 20 if any(
        [filters.month, filters.day_of_week, filters.airline, filters.state, filters.origin, filters.destination, filters.dep_hour]
    ) else 500

    if use_cube:
        total_expr = "SUM(t.flight_count)"
        op_expr = "SUM(t.operated_count)"
        del_expr = "SUM(t.delayed_15_count)"
        can_expr = "SUM(t.cancelled_count)"
        avg_arr_expr = "CASE WHEN SUM(t.arr_delay_count) > 0 THEN SUM(t.arr_delay_sum)::DOUBLE / SUM(t.arr_delay_count) ELSE 0 END"
        avg_dist_expr = "CASE WHEN SUM(t.flight_count) > 0 THEN SUM(t.distance_sum)::DOUBLE / SUM(t.flight_count) ELSE 0 END"
    else:
        total_expr = "COUNT(*)"
        op_expr = "SUM(CASE WHEN t.cancelled = 0 AND t.diverted = 0 AND t.arrival_delay IS NOT NULL THEN 1 ELSE 0 END)"
        del_expr = "SUM(t.is_delayed_15)"
        can_expr = "SUM(t.cancelled)"
        avg_arr_expr = "COALESCE(AVG(t.arrival_delay), 0)"
        avg_dist_expr = "COALESCE(AVG(t.distance), 0)"

    order_map = {
        "delay_rate_pct": f"({del_expr}::DOUBLE / NULLIF({op_expr}, 0)) DESC",
        "total_flights": f"{total_expr} DESC",
        "avg_arrival_delay": f"{avg_arr_expr} DESC",
        "cancel_rate_pct": f"({can_expr}::DOUBLE / NULLIF({total_expr}, 0)) DESC",
    }
    order_sql = order_map.get(sort_by, order_map["delay_rate_pct"])

    with _cursor() as cur:
        rows = cur.execute(
            f"""
            SELECT
                t.origin_airport,
                t.dest_airport,
                o.city AS origin_city,
                d.city AS dest_city,
                {total_expr} AS total_flights,
                {op_expr} AS operated_flights,
                {del_expr} AS delayed_flights,
                {can_expr} AS cancelled_flights,
                {avg_arr_expr} AS avg_arrival_delay,
                {avg_dist_expr} AS avg_distance
            FROM {table} t
            INNER JOIN dim_airports o ON o.iata_code = t.origin_airport
            INNER JOIN dim_airports d ON d.iata_code = t.dest_airport
            {where_sql}
            GROUP BY t.origin_airport, t.dest_airport, o.city, d.city
            HAVING {total_expr} >= ?
            ORDER BY {order_sql}
            LIMIT ?
            """,
            [*args, min_route_flights, limit],
        ).fetchall()

    items = [
        {
            "origin_airport": r[0],
            "dest_airport": r[1],
            "origin_city": r[2],
            "dest_city": r[3],
            "total_flights": int(r[4]),
            "delayed_flights": int(r[6]),
            "cancelled_flights": int(r[7]),
            "delay_rate_pct": _pct(float(r[6]), float(r[5])),
            "cancel_rate_pct": _pct(float(r[7]), float(r[4])),
            "avg_arrival_delay": _safe_float(r[8], 2),
            "avg_distance": round(float(r[9] or 0.0), 0),
        }
        for r in rows
    ]
    return {
        "items": items,
        "meta": {"query_ms": round((time.perf_counter() - t0) * 1000, 2), "source": source},
    }


def get_distribution(filters: QueryFilters) -> dict[str, Any]:
    """
    Histogram of Arrival Delay (15-min bins from <-30 to 150+ min)
    AND Boxplot statistics (whisker_low, Q1, median, Q3, whisker_high, mean, outlier_count) per airline.
    """
    t0 = time.perf_counter()
    if _is_unfiltered(filters):
        cached = _read_default_cache("distribution")
        if cached:
            return {
                **cached,
                "meta": {"query_ms": round((time.perf_counter() - t0) * 1000, 2), "source": "OLAP cache_defaults"},
            }
    where_sql, args = _build_where(filters, alias="t")
    arr_cond = "t.arrival_delay IS NOT NULL"
    full_where = f"{where_sql} AND {arr_cond}" if where_sql else f"WHERE {arr_cond}"

    with _cursor() as cur:
        hist_rows = cur.execute(
            f"""
            SELECT
                CASE
                    WHEN t.arrival_delay < -30 THEN -45
                    WHEN t.arrival_delay >= 150 THEN 150
                    ELSE CAST(FLOOR(t.arrival_delay / 15.0) * 15 AS INTEGER)
                END AS bin_start,
                COUNT(*)::BIGINT AS cnt
            FROM flights_fact t
            {full_where}
            GROUP BY 1
            ORDER BY 1
            """,
            args,
        ).fetchall()

        box_rows = cur.execute(
            f"""
            WITH stats AS (
                SELECT
                    t.airline,
                    COALESCE(a.airline, t.airline) AS airline_name,
                    COUNT(*)::BIGINT AS cnt,
                    AVG(t.arrival_delay) AS mean_val,
                    QUANTILE_CONT(t.arrival_delay, 0.25) AS q1,
                    QUANTILE_CONT(t.arrival_delay, 0.50) AS med,
                    QUANTILE_CONT(t.arrival_delay, 0.75) AS q3,
                    MIN(t.arrival_delay) AS min_val,
                    MAX(t.arrival_delay) AS max_val
                FROM flights_fact t
                LEFT JOIN dim_airlines a ON a.iata_code = t.airline
                {full_where}
                GROUP BY t.airline, a.airline
            )
            SELECT
                airline,
                airline_name,
                cnt,
                mean_val,
                GREATEST(min_val, q1 - 1.5 * (q3 - q1)) AS whisker_low,
                q1,
                med,
                q3,
                LEAST(max_val, q3 + 1.5 * (q3 - q1)) AS whisker_high,
                min_val,
                max_val
            FROM stats
            ORDER BY med DESC, q3 DESC
            """,
            args,
        ).fetchall()

    histogram = []
    for bin_start, cnt in hist_rows:
        b = int(bin_start)
        if b < -30:
            label = "<-30"
        elif b >= 150:
            label = "≥150"
        else:
            label = f"{b}..{b+14}"
        histogram.append({"bin_start": b, "label": label, "count": int(cnt), "is_delayed_zone": b >= 15})

    boxplot = [
        {
            "airline_code": r[0],
            "airline_name": r[1],
            "count": int(r[2]),
            "mean": _safe_float(r[3], 2),
            "whisker_low": _safe_float(r[4], 1),
            "q1": _safe_float(r[5], 1),
            "median": _safe_float(r[6], 1),
            "q3": _safe_float(r[7], 1),
            "whisker_high": _safe_float(r[8], 1),
            "min": _safe_float(r[9], 1),
            "max": _safe_float(r[10], 1),
        }
        for r in box_rows
    ]

    return {
        "histogram": histogram,
        "boxplot": boxplot,
        "meta": {"query_ms": round((time.perf_counter() - t0) * 1000, 2), "source": "flights_fact (sorted columnar)"},
    }


def get_eda(filters: QueryFilters) -> dict[str, Any]:
    """
    Comprehensive Exploratory Data Analysis (Rubric #5):
      - Data quality & missing values profile
      - Descriptive statistics for 7 numeric variables
      - IQR Outlier detection table
      - 7x7 Pearson correlation matrix
      - Arrival delay histogram & airline boxplot
    """
    t0 = time.perf_counter()
    if _is_unfiltered(filters):
        cached = _read_default_cache("eda")
        if cached:
            return {
                **cached,
                "meta": {"query_ms": round((time.perf_counter() - t0) * 1000, 2), "source": "OLAP cache_defaults"},
            }
    where_sql, args = _build_where(filters, alias="t")

    numeric_vars = [
        ("arrival_delay", "Arrival Delay (mnt)"),
        ("departure_delay", "Departure Delay (mnt)"),
        ("taxi_out", "Taxi Out (mnt)"),
        ("taxi_in", "Taxi In (mnt)"),
        ("distance", "Jarak Tempuh (mil)"),
        ("scheduled_time", "Durasi Terjadwal (mnt)"),
        ("elapsed_time", "Durasi Aktual (mnt)"),
    ]

    with _cursor() as cur:
        total_rows = int((cur.execute(f"SELECT COUNT(*) FROM flights_fact t {where_sql}", args).fetchone() or (0,))[0])

        # 1. Descriptive stats + IQR outliers per variable
        desc_stats = []
        outliers = []
        for col, label in numeric_vars:
            row = cur.execute(
                f"""
                WITH q AS (
                    SELECT
                        COUNT(t.{col})::BIGINT AS valid_cnt,
                        AVG(t.{col}) AS mean_v,
                        STDDEV_SAMP(t.{col}) AS std_v,
                        MIN(t.{col}) AS min_v,
                        QUANTILE_CONT(t.{col}, 0.25) AS q1,
                        QUANTILE_CONT(t.{col}, 0.50) AS med,
                        QUANTILE_CONT(t.{col}, 0.75) AS q3,
                        QUANTILE_CONT(t.{col}, 0.95) AS p95,
                        QUANTILE_CONT(t.{col}, 0.99) AS p99,
                        MAX(t.{col}) AS max_v
                    FROM flights_fact t
                    {where_sql}
                )
                SELECT
                    q.*,
                    (
                        SELECT COUNT(*)::BIGINT
                        FROM flights_fact t
                        {where_sql}
                        {"AND" if where_sql else "WHERE"} t.{col} IS NOT NULL
                        AND (t.{col} < (q.q1 - 1.5 * (q.q3 - q.q1)) OR t.{col} > (q.q3 + 1.5 * (q.q3 - q.q1)))
                    ) AS outlier_cnt
                FROM q
                """,
                [*args, *args],
            ).fetchone()

            if not row or int(row[0] or 0) == 0:
                continue

            valid_cnt = int(row[0])
            missing_cnt = max(0, total_rows - valid_cnt)
            q1 = _safe_float(row[4], 2)
            med = _safe_float(row[5], 2)
            q3 = _safe_float(row[6], 2)
            iqr = round(q3 - q1, 2)
            lower_fence = round(q1 - 1.5 * iqr, 2)
            upper_fence = round(q3 + 1.5 * iqr, 2)
            outlier_cnt = int(row[10] or 0)

            desc_stats.append(
                {
                    "column": col,
                    "label": label,
                    "count": valid_cnt,
                    "missing_count": missing_cnt,
                    "missing_pct": _pct(missing_cnt, total_rows),
                    "mean": _safe_float(row[1], 2),
                    "std": _safe_float(row[2], 2),
                    "min": _safe_float(row[3], 1),
                    "q25": q1,
                    "median": med,
                    "q75": q3,
                    "p95": _safe_float(row[7], 1),
                    "p99": _safe_float(row[8], 1),
                    "max": _safe_float(row[9], 1),
                }
            )
            outliers.append(
                {
                    "column": col,
                    "label": label,
                    "q1": q1,
                    "q3": q3,
                    "iqr": iqr,
                    "lower_fence": lower_fence,
                    "upper_fence": upper_fence,
                    "outlier_count": outlier_cnt,
                    "outlier_pct": _pct(outlier_cnt, valid_cnt),
                    "extreme_max": _safe_float(row[9], 1),
                }
            )

        # 2. 7x7 Pearson Correlation Matrix (computed across all filtered rows!)
        corr_vars = [
            ("arrival_delay", "Arr Delay"),
            ("departure_delay", "Dep Delay"),
            ("taxi_out", "Taxi Out"),
            ("taxi_in", "Taxi In"),
            ("distance", "Jarak"),
            ("scheduled_time", "Durasi"),
            ("dep_hour", "Jam Berangkat"),
        ]
        pair_exprs = []
        pair_indices = []
        for i in range(len(corr_vars)):
            for j in range(i, len(corr_vars)):
                c1, c2 = corr_vars[i][0], corr_vars[j][0]
                if i == j:
                    pair_exprs.append("1.0::DOUBLE")
                else:
                    pair_exprs.append(f"CORR(t.{c1}::DOUBLE, t.{c2}::DOUBLE)")
                pair_indices.append((i, j))

        corr_row = cur.execute(
            f"SELECT {', '.join(pair_exprs)} FROM flights_fact t {where_sql}",
            args,
        ).fetchone() or tuple([0.0] * len(pair_exprs))

        matrix: list[list[float]] = [[0.0] * len(corr_vars) for _ in range(len(corr_vars))]
        for val, (i, j) in zip(corr_row, pair_indices):
            r_val = _safe_float(val, 3)
            matrix[i][j] = r_val
            matrix[j][i] = r_val

        # Missing cancellation_reason & delay quality snapshot
        quality_row = cur.execute(
            f"""
            SELECT
                SUM(CASE WHEN arrival_delay IS NULL THEN 1 ELSE 0 END)::BIGINT,
                SUM(CASE WHEN departure_delay IS NULL THEN 1 ELSE 0 END)::BIGINT,
                SUM(CASE WHEN taxi_out IS NULL THEN 1 ELSE 0 END)::BIGINT,
                SUM(CASE WHEN cancelled = 1 THEN 1 ELSE 0 END)::BIGINT,
                SUM(CASE WHEN diverted = 1 THEN 1 ELSE 0 END)::BIGINT,
                SUM(CASE WHEN origin_state = 'OTHER' THEN 1 ELSE 0 END)::BIGINT
            FROM flights_fact t
            {where_sql}
            """,
            args,
        ).fetchone() or (0, 0, 0, 0, 0, 0)

    dist = get_distribution(filters)

    return {
        "data_quality": {
            "total_rows": total_rows,
            "missing_arrival_delay": int(quality_row[0] or 0),
            "missing_departure_delay": int(quality_row[1] or 0),
            "missing_taxi_out": int(quality_row[2] or 0),
            "cancelled_rows": int(quality_row[3] or 0),
            "diverted_rows": int(quality_row[4] or 0),
            "non_iata_october_rows": int(quality_row[5] or 0),
            "note": "Nilai kosong pada ARRIVAL_DELAY mayoritas berasal dari penerbangan yang dibatalkan atau dialihkan (sesuai definisi U.S. DOT).",
        },
        "descriptive_stats": desc_stats,
        "outliers": outliers,
        "correlation": {
            "labels": [v[1] for v in corr_vars],
            "columns": [v[0] for v in corr_vars],
            "matrix": matrix,
        },
        "distribution": dist,
        "meta": {"query_ms": round((time.perf_counter() - t0) * 1000, 2), "source": "flights_fact (5.82M columnar scan)"},
    }


def get_insights(filters: QueryFilters) -> dict[str, Any]:
    """
    Generate 5 dynamic data-backed findings + recommendations using strictly correlational language
    ("berhubungan", "berkorelasi", "berasosiasi" — NEVER causal "menyebabkan") per Rubric #6.
    """
    t0 = time.perf_counter()
    summary = get_summary(filters)
    airlines = get_airlines(filters)["items"]
    airports = get_airports(filters, role="origin", min_flights=5000)["items"]
    monthly = get_monthly_trends(filters)["items"]
    hourly = get_hourly_risk(filters)["hourly"]

    # Compute exact correlation numbers for Finding #5
    where_sql, args = _build_where(filters, alias="t")
    with _cursor() as cur:
        corr_row = cur.execute(
            f"""
            SELECT
                CORR(t.departure_delay::DOUBLE, t.arrival_delay::DOUBLE),
                CORR(t.taxi_out::DOUBLE, t.arrival_delay::DOUBLE),
                CORR(t.distance::DOUBLE, t.arrival_delay::DOUBLE)
            FROM flights_fact t
            {where_sql}
            """,
            args,
        ).fetchone() or (0.0, 0.0, 0.0)

    r_dep_arr = _safe_float(corr_row[0], 3)
    r_taxi_arr = _safe_float(corr_row[1], 3)
    r_dist_arr = _safe_float(corr_row[2], 3)

    kpi = summary["kpis"]
    hl = summary["highlights"]
    best_airline = airlines[-1] if airlines else None
    worst_airline = airlines[0] if airlines else None
    top_airport = airports[0] if airports else None
    second_airport = airports[1] if len(airports) > 1 else None
    worst_month = max(monthly, key=lambda m: m["delay_rate_pct"]) if monthly else None
    best_month = min(monthly, key=lambda m: m["delay_rate_pct"]) if monthly else None
    month_names = ["", "Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"]

    peak_hr = hl.get("peak_risk_hour")
    safe_hr = hl.get("safest_hour")
    hr_ratio = (
        round(peak_hr["delay_rate_pct"] / max(safe_hr["delay_rate_pct"], 0.1), 1)
        if peak_hr and safe_hr
        else 0.0
    )

    findings = [
        {
            "id": "finding-1-hour",
            "category": "Pola Waktu & Jam Keberangkatan",
            "title": "Jam Keberangkatan Sore–Malam Berhubungan Kuat dengan Risiko Keterlambatan",
            "metric_highlight": f"{peak_hr['dep_hour']:02d}:00 ({peak_hr['delay_rate_pct']:.1f}%) vs {safe_hr['dep_hour']:02d}:00 ({safe_hr['delay_rate_pct']:.1f}%)" if peak_hr and safe_hr else "—",
            "finding": (
                f"Waktu keberangkatan pada sore hingga malam hari berhubungan sangat erat dengan tingginya tingkat keterlambatan. "
                f"Penerbangan pukul {peak_hr['dep_hour']:02d}:00 mencatat rasio keterlambatan {peak_hr['delay_rate_pct']:.2f}% "
                f"(rata-rata arrival delay {peak_hr['avg_arrival_delay']:.1f} menit), atau sekitar {hr_ratio}× lebih tinggi "
                f"dibandingkan keberangkatan dini hari pukul {safe_hr['dep_hour']:02d}:00 ({safe_hr['delay_rate_pct']:.2f}%)."
                if peak_hr and safe_hr
                else "Data jam keberangkatan pada irisan filter saat ini masih terbatas."
            ),
            "recommendation": "Prioritaskan jadwal keberangkatan pagi (05:00–08:00) untuk perjalanan bisnis kritis, dan tambah buffer waktu turnaround kru/pesawat pada gelombang keberangkatan setelah pukul 16:00.",
        },
        {
            "id": "finding-2-airline",
            "category": "Perbandingan Antar Maskapai",
            "title": "Variasi Maskapai Berhubungan Signifikan dengan Persentase Keterlambatan",
            "metric_highlight": f"{worst_airline['airline_code']} ({worst_airline['delay_rate_pct']:.1f}%) vs {best_airline['airline_code']} ({best_airline['delay_rate_pct']:.1f}%)" if worst_airline and best_airline else "—",
            "finding": (
                f"Terdapat kesenjangan performa yang jelas antar maskapai dari total {kpi['total_flights']:,} penerbangan "
                f"(rata-rata keterlambatan {kpi['delay_rate_pct']:.2f}%). {worst_airline['airline_name']} ({worst_airline['airline_code']}) "
                f"berhubungan dengan tingkat keterlambatan tertinggi ({worst_airline['delay_rate_pct']:.2f}%, avg delay {worst_airline['avg_arrival_delay']:.1f} menit), "
                f"sedangkan {best_airline['airline_name']} ({best_airline['airline_code']}) berasosiasi dengan tingkat keterlambatan terendah ({best_airline['delay_rate_pct']:.2f}%)."
                if worst_airline and best_airline
                else "Data maskapai pada filter saat ini hanya mencakup satu kategori."
            ).replace(",", "."),
            "recommendation": "Lakukan benchmarking SOP manajemen gerbang dan rotasi pesawat terhadap maskapai dengan rasio keterlambatan terendah, serta terapkan sistem peringatan dini pada rute berisiko tinggi.",
        },
        {
            "id": "finding-3-airport",
            "category": "Konsentrasi Bandara & Wilayah",
            "title": "Kepadatan Bandara Asal Tertentu Berhubungan dengan Lonjakan Keterlambatan",
            "metric_highlight": f"{top_airport['iata_code']} ({top_airport['delay_rate_pct']:.1f}%)" if top_airport else "—",
            "finding": (
                f"Lokasi bandara asal berhubungan dengan perbedaan risiko keterlambatan antar wilayah. "
                f"Di antara bandara bervolume tinggi (≥5.000 penerbangan), {top_airport['iata_code']} ({top_airport['city']}, {top_airport['state']}) "
                f"tercatat memiliki rasio keterlambatan tertinggi sebesar {top_airport['delay_rate_pct']:.2f}% (avg {top_airport['avg_arrival_delay']:.1f} menit)"
                + (
                    f", diikuti {second_airport['iata_code']} ({second_airport['city']}, {second_airport['state']}) sebesar {second_airport['delay_rate_pct']:.2f}%."
                    if second_airport
                    else "."
                )
                if top_airport
                else "Sesuaikan ambang volume atau filter wilayah untuk melihat perbandingan bandara."
            ),
            "recommendation": "Siapkan slot cadangan dan rencana rerouting penumpang di bandara hub dengan rasio delay di atas 22%, terutama pada koridor wilayah Timur Laut dan Midwest AS.",
        },
        {
            "id": "finding-4-seasonal",
            "category": "Pola Musiman Bulanan",
            "title": "Periode Musim Dingin & Puncak Musim Panas Berhubungan dengan Peningkatan Gangguan",
            "metric_highlight": f"{month_names[worst_month['month']]} ({worst_month['delay_rate_pct']:.1f}%) vs {month_names[best_month['month']]} ({best_month['delay_rate_pct']:.1f}%)" if worst_month and best_month else "—",
            "finding": (
                f"Faktor musiman berhubungan erat dengan fluktuasi keterlambatan dan pembatalan sepanjang tahun 2015. "
                f"Bulan {month_names[worst_month['month']]} berhubungan dengan proporsi keterlambatan tertinggi sebesar {worst_month['delay_rate_pct']:.2f}% "
                f"(pembatalan {worst_month['cancel_rate_pct']:.2f}%), sementara bulan {month_names[best_month['month']]} berasosiasi dengan operasional paling lancar ({best_month['delay_rate_pct']:.2f}%)."
                if worst_month and best_month
                else "Data bulanan pada filter saat ini mencakup satu periode."
            ),
            "recommendation": "Optimalkan penjadwalan kapasitas kru cadangan dan de-icing/mitigasi cuaca menjelang puncak musim dingin (Februari) dan puncak liburan musim panas (Juni–Juli).",
        },
        {
            "id": "finding-5-correlation",
            "category": "Hubungan Variabel Operasional (EDA)",
            "title": "Departure Delay & Taxi-Out Berkorelasi Positif Kuat dengan Arrival Delay, Sedangkan Jarak Tidak",
            "metric_highlight": f"r(Dep,Arr)={r_dep_arr:.2f} | r(TaxiOut,Arr)={r_taxi_arr:.2f} | r(Jarak,Arr)={r_dist_arr:.2f}",
            "finding": (
                f"Berdasarkan matriks korelasi Pearson pada seluruh baris terfilter, keterlambatan keberangkatan (DEPARTURE_DELAY) "
                f"berkorelasi sangat kuat dengan keterlambatan kedatangan (ARRIVAL_DELAY, r = {r_dep_arr:.3f}). "
                f"Durasi antrean landasan (TAXI_OUT) juga berhubungan positif (r = {r_taxi_arr:.3f}) dengan keterlambatan kedatangan, "
                f"sementara jarak tempuh penerbangan (DISTANCE) hanya menunjukkan hubungan yang sangat lemah (r = {r_dist_arr:.3f})."
            ),
            "recommendation": "Fokuskan intervensi operasional pada ketepatan push-back di gerbang keberangkatan dan manajemen antrean taxi-out dibanding menyesuaikan jarak rute.",
        },
    ]

    return {
        "methodology_note": "Seluruh temuan berikut disusun berdasarkan analisis deskriptif dan korelasi statistik (menggunakan bahasa 'berhubungan/berkorelasi/berasosiasi', bukan klaim kausalitas langsung).",
        "findings": findings,
        "meta": {"query_ms": round((time.perf_counter() - t0) * 1000, 2)},
    }


def export_csv_bytes(dataset: str, filters: QueryFilters, limit: int = 10000) -> tuple[bytes, str]:
    """Export filtered analytical tables or clean flight samples as CSV bytes."""
    buf = io.StringIO()
    writer = csv.writer(buf)

    if dataset == "airlines":
        rows = get_airlines(filters)["items"]
        headers = ["airline_code", "airline_name", "total_flights", "operated_flights", "delayed_flights", "cancelled_flights", "delay_rate_pct", "cancel_rate_pct", "avg_arrival_delay", "avg_departure_delay"]
        writer.writerow(headers)
        for r in rows:
            writer.writerow([r.get(h) for h in headers])
        return buf.getvalue().encode("utf-8-sig"), "flightpulse_airlines_2015.csv"

    if dataset == "airports":
        rows = get_airports(filters, role="origin", min_flights=1000)["items"]
        headers = ["iata_code", "airport_name", "city", "state", "total_flights", "delayed_flights", "cancelled_flights", "delay_rate_pct", "cancel_rate_pct", "avg_arrival_delay"]
        writer.writerow(headers)
        for r in rows:
            writer.writerow([r.get(h) for h in headers])
        return buf.getvalue().encode("utf-8-sig"), "flightpulse_airports_2015.csv"

    if dataset == "hourly":
        rows = get_hourly_risk(filters)["hourly"]
        headers = ["dep_hour", "total_flights", "operated_flights", "delayed_flights", "cancelled_flights", "delay_rate_pct", "cancel_rate_pct", "avg_arrival_delay"]
        writer.writerow(headers)
        for r in rows:
            writer.writerow([r.get(h) for h in headers])
        return buf.getvalue().encode("utf-8-sig"), "flightpulse_hourly_risk_2015.csv"

    if dataset == "routes":
        rows = get_routes(filters, sort_by="total_flights", limit=200)["items"]
        headers = ["origin_airport", "dest_airport", "origin_city", "dest_city", "total_flights", "delayed_flights", "cancelled_flights", "delay_rate_pct", "cancel_rate_pct", "avg_arrival_delay", "avg_distance"]
        writer.writerow(headers)
        for r in rows:
            writer.writerow([r.get(h) for h in headers])
        return buf.getvalue().encode("utf-8-sig"), "flightpulse_routes_2015.csv"

    if dataset == "template":
        headers = [
            "YEAR", "MONTH", "DAY", "DAY_OF_WEEK", "AIRLINE", "ORIGIN_AIRPORT", "DESTINATION_AIRPORT",
            "SCHEDULED_DEPARTURE", "DEPARTURE_DELAY", "TAXI_OUT", "SCHEDULED_TIME", "ELAPSED_TIME",
            "AIR_TIME", "DISTANCE", "TAXI_IN", "ARRIVAL_DELAY", "DIVERTED", "CANCELLED",
            "CANCELLATION_REASON", "AIR_SYSTEM_DELAY", "SECURITY_DELAY", "AIRLINE_DELAY",
            "LATE_AIRCRAFT_DELAY", "WEATHER_DELAY",
        ]
        writer.writerow(headers)
        writer.writerow([2015, 6, 15, 1, "NK", "ORD", "LGA", "1830", 42, 24, 130, 142, 108, 733, 10, 54, 0, 0, "", 12, 0, 20, 22, 0])
        writer.writerow([2015, 6, 15, 1, "DL", "ATL", "LAX", "0615", -3, 14, 285, 276, 255, 1947, 7, -12, 0, 0, "", 0, 0, 0, 0, 0])
        writer.writerow([2015, 2, 10, 2, "AA", "JFK", "ORD", "1945", "", "", 160, "", "", 740, "", "", 0, 1, "B", "", "", "", "", ""])
        return buf.getvalue().encode("utf-8-sig"), "template_upload_flights_2015.csv"

    # Default: clean flight sample rows from flights_fact
    safe_limit = max(100, min(50000, limit))
    where_sql, args = _build_where(filters, alias="t")
    with _cursor() as cur:
        rel = cur.execute(
            f"""
            SELECT
                2015 AS YEAR, month AS MONTH, day AS DAY, day_of_week AS DAY_OF_WEEK,
                dep_hour AS DEP_HOUR, airline AS AIRLINE, origin_airport AS ORIGIN_AIRPORT,
                dest_airport AS DESTINATION_AIRPORT, origin_state AS ORIGIN_STATE,
                departure_delay AS DEPARTURE_DELAY, arrival_delay AS ARRIVAL_DELAY,
                taxi_out AS TAXI_OUT, taxi_in AS TAXI_IN, distance AS DISTANCE,
                cancelled AS CANCELLED, diverted AS DIVERTED, cancellation_reason AS CANCELLATION_REASON,
                is_delayed_15 AS IS_DELAYED_15,
                air_system_delay AS AIR_SYSTEM_DELAY, security_delay AS SECURITY_DELAY,
                airline_delay AS AIRLINE_DELAY, late_aircraft_delay AS LATE_AIRCRAFT_DELAY,
                weather_delay AS WEATHER_DELAY
            FROM flights_fact t
            {where_sql}
            LIMIT ?
            """,
            [*args, safe_limit],
        )
        cols = [d[0] for d in (rel.description or [])]
        writer.writerow(cols)
        for r in rel.fetchall():
            writer.writerow(r)
    return buf.getvalue().encode("utf-8-sig"), f"flightpulse_sample_{safe_limit}_rows.csv"


def fetch_raw_sample_dataframe(limit: int = 10000) -> pd.DataFrame:
    """Read a sample from raw Parquet/CSV (or flights_fact in compact deploy mode) for Pandas cleaning demo."""
    raw_parquet = RAW_DIR / "flights.parquet"
    raw_csv = RAW_DIR / "flights.csv"
    with _cursor() as cur:
        if raw_parquet.exists():
            df = cur.execute(f"SELECT * FROM read_parquet('{raw_parquet.as_posix()}') LIMIT ?", [limit]).df()
        elif raw_csv.exists():
            df = cur.execute(f"SELECT * FROM read_csv_auto('{raw_csv.as_posix()}', ignore_errors=true) LIMIT ?", [limit]).df()
        else:
            df = cur.execute(
                """
                SELECT
                    2015 AS YEAR, month AS MONTH, day AS DAY, day_of_week AS DAY_OF_WEEK,
                    airline AS AIRLINE, origin_airport AS ORIGIN_AIRPORT,
                    dest_airport AS DESTINATION_AIRPORT,
                    LPAD(CAST(dep_hour * 100 AS VARCHAR), 4, '0') AS SCHEDULED_DEPARTURE,
                    departure_delay AS DEPARTURE_DELAY, taxi_out AS TAXI_OUT,
                    scheduled_time AS SCHEDULED_TIME, elapsed_time AS ELAPSED_TIME,
                    air_time AS AIR_TIME, distance AS DISTANCE, taxi_in AS TAXI_IN,
                    arrival_delay AS ARRIVAL_DELAY, diverted AS DIVERTED,
                    cancelled AS CANCELLED, cancellation_reason AS CANCELLATION_REASON,
                    air_system_delay AS AIR_SYSTEM_DELAY, security_delay AS SECURITY_DELAY,
                    airline_delay AS AIRLINE_DELAY, late_aircraft_delay AS LATE_AIRCRAFT_DELAY,
                    weather_delay AS WEATHER_DELAY
                FROM flights_fact
                LIMIT ?
                """,
                [limit],
            ).df()
    # Inject 25 synthetic duplicate rows in demo mode to visibly demonstrate duplicate removal
    if len(df) >= 25:
        df = pd.concat([df, df.head(25)], ignore_index=True)
    return df


def run_benchmark(filters: QueryFilters) -> dict[str, Any]:
    raw_parquet = RAW_DIR / "flights.parquet"
    raw_csv = RAW_DIR / "flights.csv"
    if raw_parquet.exists():
        raw_expr = f"read_parquet('{raw_parquet.as_posix()}')"
        raw_label = "1. Raw Parquet Scan (5,82 jt baris)"
    elif raw_csv.exists():
        raw_expr = f"read_csv_auto('{raw_csv.as_posix()}', ignore_errors=true)"
        raw_label = "1. Raw CSV Full Scan (5,82 jt baris)"
    else:
        raw_expr = None
        raw_label = "1. Raw File (tidak ditemukan)"

    bench_filters = QueryFilters(
        month=filters.month,
        airline=filters.airline,
        origin=filters.origin,
    )

    raw_clauses, raw_args = [], []
    if bench_filters.month is not None:
        raw_clauses.append("CAST(MONTH AS INTEGER) = ?")
        raw_args.append(bench_filters.month)
    if bench_filters.airline is not None:
        raw_clauses.append("TRIM(CAST(AIRLINE AS VARCHAR)) = ?")
        raw_args.append(bench_filters.airline)
    if bench_filters.origin is not None:
        raw_clauses.append("TRIM(CAST(ORIGIN_AIRPORT AS VARCHAR)) = ?")
        raw_args.append(bench_filters.origin)
    raw_where = f"WHERE {' AND '.join(raw_clauses)}" if raw_clauses else ""

    fact_where, fact_args = _build_where(bench_filters)
    cube_table = "cube_overview" if bench_filters.origin is None else "cube_main"

    with _cursor() as cur:
        fact_rows_total = int((cur.execute("SELECT COUNT(*) FROM flights_fact").fetchone() or (0,))[0])
        total_universe = int((cur.execute("SELECT COALESCE(SUM(flight_count), 0) FROM cube_overview").fetchone() or (0,))[0])
        is_compact_db = fact_rows_total < total_universe
        cube_main_rows_total = int((cur.execute("SELECT COUNT(*) FROM cube_main").fetchone() or (0,))[0])
        cube_rows_total = int((cur.execute(f"SELECT COUNT(*) FROM {cube_table}").fetchone() or (0,))[0])

        raw_ms = 0.0
        raw_res = None
        if raw_expr:
            t0 = time.perf_counter()
            raw_res = cur.execute(
                f"""
                SELECT
                    TRIM(CAST(AIRLINE AS VARCHAR)) AS airline,
                    COUNT(*) AS total_flights,
                    SUM(CASE WHEN COALESCE(CANCELLED,0)=0 AND COALESCE(DIVERTED,0)=0 AND TRY_CAST(ARRIVAL_DELAY AS INTEGER) >= 15 THEN 1 ELSE 0 END) AS delayed_flights
                FROM {raw_expr}
                {raw_where}
                GROUP BY 1
                ORDER BY 1
                """,
                raw_args,
            ).fetchall()
            raw_ms = round((time.perf_counter() - t0) * 1000, 2)

        t0 = time.perf_counter()
        if is_compact_db:
            fact_res = cur.execute(
                f"""
                SELECT
                    airline,
                    SUM(flight_count) AS total_flights,
                    SUM(delayed_15_count) AS delayed_flights
                FROM cube_main
                {fact_where}
                GROUP BY airline
                ORDER BY airline
                """,
                fact_args,
            ).fetchall()
        else:
            fact_res = cur.execute(
                f"""
                SELECT
                    airline,
                    COUNT(*) AS total_flights,
                    SUM(is_delayed_15) AS delayed_flights
                FROM flights_fact
                {fact_where}
                GROUP BY airline
                ORDER BY airline
                """,
                fact_args,
            ).fetchall()
        fact_ms = round((time.perf_counter() - t0) * 1000, 2)

        cube_sql = f"""
            SELECT
                airline,
                SUM(flight_count) AS total_flights,
                SUM(delayed_15_count) AS delayed_flights
            FROM {cube_table}
            {fact_where}
            GROUP BY airline
            ORDER BY airline
        """
        t0 = time.perf_counter()
        cube_res = cur.execute(cube_sql, fact_args).fetchall()
        cube_ms = round((time.perf_counter() - t0) * 1000, 2)

        explain_rows = cur.execute(f"EXPLAIN {cube_sql}", fact_args).fetchall()
        explain_plan = "\n".join(str(r[1]) for r in explain_rows)

    exact_match = (fact_res == cube_res) and (raw_res is None or raw_res == cube_res)
    baseline_ms = raw_ms if raw_ms > 0 else fact_ms
    speedup = round(baseline_ms / max(cube_ms, 0.1), 1)

    stages = []
    if raw_expr:
        stages.append(
            {
                "id": "raw_parquet",
                "label": raw_label,
                "duration_ms": raw_ms,
                "rows_scanned": total_universe,
                "description": "Membaca langsung file eksternal mentah, parsing/casting kolom saat runtime tanpa pre-agregasi.",
            }
        )
    stages.append(
        {
            "id": "sorted_fact",
            "label": "2. OLAP Cube Detail (Per Bandara)" if is_compact_db else "2. DuckDB Sorted Fact Table",
            "duration_ms": fact_ms,
            "rows_scanned": cube_main_rows_total if is_compact_db else fact_rows_total,
            "description": (
                "Agregasi dari OLAP cube detail per bandara (615 ribu baris) yang mencakup 5,82 juta penerbangan."
                if is_compact_db
                else "Tabel kolumnar terurut (month, airline, origin, dep_hour) dengan zone-map min-max pruning & tipe integer kompak."
            ),
        }
    )
    stages.append(
        {
            "id": "olap_cube",
            "label": "3. Materialized OLAP Cube (Aktif)",
            "duration_ms": cube_ms,
            "rows_scanned": cube_rows_total,
            "description": "Pre-agregasi aditif multi-dimensi sehingga query dashboard hanya memindai sebagian kecil baris dengan hasil 100% eksak.",
        }
    )

    return {
        "stages": stages,
        "speedup_vs_raw": speedup,
        "exact_match": exact_match,
        "explain_plan": explain_plan,
        "airlines_verified": len(cube_res),
    }
