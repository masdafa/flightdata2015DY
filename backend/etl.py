"""
DuckDB Big Data ETL & OLAP Pre-Aggregation Pipeline for Scenario 31
(2015 U.S. DOT Flight Delays and Cancellations, ~5.82 million rows).

Creates data/flights.duckdb containing:
  1. dim_airlines        - 14 U.S. DOT carriers
  2. dim_airports        - 322 IATA airports with city, state, lat/lon coordinates
  3. flights_fact        - Cleaned columnar fact table sorted by (month, airline, origin_airport, dep_hour)
                           with taxi_out, taxi_in, scheduled_time, elapsed_time, air_time, origin_state for full EDA & Wilayah filter
  4. cube_main           - Pre-aggregated OLAP cube by (month, day_of_week, dep_hour, airline, origin_airport, origin_state)
  5. cube_dest           - Pre-aggregated OLAP cube by (month, day_of_week, dep_hour, airline, dest_airport, origin_state)
  6. cube_routes         - Pre-aggregated OLAP cube by (month, airline, origin_airport, dest_airport, origin_state)
  7. cube_overview       - Ultra-compact OLAP cube by (month, day_of_week, dep_hour, airline) (~23K rows, ~250x compression)
"""

from __future__ import annotations

import json
import math
import os
import tempfile
import time
from pathlib import Path

import duckdb
import pandas as pd

ROOT_DIR = Path(__file__).resolve().parent.parent
RAW_DIR = ROOT_DIR / "data" / "raw"
DB_PATH = ROOT_DIR / "data" / "flights.duckdb"


def _configure_con(con: duckdb.DuckDBPyConnection) -> None:
    threads = int(os.environ.get("DUCKDB_THREADS", str(min(4, max(2, os.cpu_count() or 2)))))
    mem_limit = os.environ.get("DUCKDB_MEMORY_LIMIT", "1GB")
    tmp_dir = Path(tempfile.gettempdir()) / "duckdb_flightpulse"
    tmp_dir.mkdir(parents=True, exist_ok=True)
    con.execute(f"PRAGMA threads={threads}")
    con.execute(f"PRAGMA memory_limit='{mem_limit}'")
    con.execute(f"PRAGMA temp_directory='{tmp_dir.as_posix()}'")


def _safe_float(val, digits: int = 2) -> float:
    if val is None:
        return 0.0
    f = float(val)
    if math.isnan(f) or math.isinf(f):
        return 0.0
    return round(f, digits)


def _pct(num: float, den: float) -> float:
    return round((num / den) * 100.0, 2) if den and den > 0 else 0.0


def _source_expr(stem: str) -> str:
    parquet_path = RAW_DIR / f"{stem}.parquet"
    csv_path = RAW_DIR / f"{stem}.csv"
    if parquet_path.exists():
        return f"read_parquet('{parquet_path.as_posix()}')"
    if csv_path.exists():
        return f"read_csv_auto('{csv_path.as_posix()}', ignore_errors=true)"
    raise FileNotFoundError(
        f"Dataset file '{stem}.parquet' or '{stem}.csv' not found in {RAW_DIR}. "
        "Run `python backend/download_data.py` or place Kaggle CSV files into data/raw/."
    )


def _materialize_cubes(con: duckdb.DuckDBPyConnection) -> dict:
    """Build all 4 additive OLAP cubes from flights_fact inside an open DuckDB connection."""
    for name in ("cube_main", "cube_dest", "cube_routes", "cube_overview"):
        con.execute(f"DROP TABLE IF EXISTS {name};")

    # Cube 1: Main cube (origin airport + origin_state)
    step = time.perf_counter()
    con.execute("""
        CREATE TABLE cube_main AS
        SELECT
            month,
            day_of_week,
            dep_hour,
            airline,
            origin_airport,
            origin_state,
            COUNT(*)::BIGINT AS flight_count,
            SUM(CASE WHEN cancelled = 0 AND diverted = 0 AND arrival_delay IS NOT NULL THEN 1 ELSE 0 END)::BIGINT AS operated_count,
            SUM(is_delayed_15)::BIGINT AS delayed_15_count,
            SUM(cancelled)::BIGINT AS cancelled_count,
            SUM(diverted)::BIGINT AS diverted_count,
            COALESCE(SUM(CASE WHEN arrival_delay IS NOT NULL THEN arrival_delay ELSE 0 END), 0)::BIGINT AS arr_delay_sum,
            SUM(CASE WHEN arrival_delay IS NOT NULL THEN 1 ELSE 0 END)::BIGINT AS arr_delay_count,
            COALESCE(SUM(CASE WHEN is_delayed_15 = 1 THEN arrival_delay ELSE 0 END), 0)::BIGINT AS delayed_arr_delay_sum,
            COALESCE(SUM(CASE WHEN departure_delay IS NOT NULL THEN departure_delay ELSE 0 END), 0)::BIGINT AS dep_delay_sum,
            SUM(CASE WHEN departure_delay IS NOT NULL THEN 1 ELSE 0 END)::BIGINT AS dep_delay_count,
            SUM(air_system_delay)::BIGINT AS air_system_delay_sum,
            SUM(security_delay)::BIGINT AS security_delay_sum,
            SUM(airline_delay)::BIGINT AS airline_delay_sum,
            SUM(late_aircraft_delay)::BIGINT AS late_aircraft_delay_sum,
            SUM(weather_delay)::BIGINT AS weather_delay_sum,
            SUM(CASE WHEN cancellation_reason = 'A' THEN 1 ELSE 0 END)::BIGINT AS cancel_a,
            SUM(CASE WHEN cancellation_reason = 'B' THEN 1 ELSE 0 END)::BIGINT AS cancel_b,
            SUM(CASE WHEN cancellation_reason = 'C' THEN 1 ELSE 0 END)::BIGINT AS cancel_c,
            SUM(CASE WHEN cancellation_reason = 'D' THEN 1 ELSE 0 END)::BIGINT AS cancel_d
        FROM flights_fact
        GROUP BY month, day_of_week, dep_hour, airline, origin_airport, origin_state
        ORDER BY month, airline, origin_airport, dep_hour;
    """)
    cube_main_rows = int((con.execute("SELECT COUNT(*) FROM cube_main").fetchone() or (0,))[0])
    print(f"[etl] Built cube_main ({cube_main_rows:,} rows) in {time.perf_counter() - step:.2f}s", flush=True)

    # Cube 2: Destination airport cube (also tracks origin_state for Wilayah filter)
    step = time.perf_counter()
    con.execute("""
        CREATE TABLE cube_dest AS
        SELECT
            month,
            day_of_week,
            dep_hour,
            airline,
            dest_airport,
            origin_state,
            COUNT(*)::BIGINT AS flight_count,
            SUM(CASE WHEN cancelled = 0 AND diverted = 0 AND arrival_delay IS NOT NULL THEN 1 ELSE 0 END)::BIGINT AS operated_count,
            SUM(is_delayed_15)::BIGINT AS delayed_15_count,
            SUM(cancelled)::BIGINT AS cancelled_count,
            SUM(diverted)::BIGINT AS diverted_count,
            COALESCE(SUM(CASE WHEN arrival_delay IS NOT NULL THEN arrival_delay ELSE 0 END), 0)::BIGINT AS arr_delay_sum,
            SUM(CASE WHEN arrival_delay IS NOT NULL THEN 1 ELSE 0 END)::BIGINT AS arr_delay_count,
            COALESCE(SUM(CASE WHEN is_delayed_15 = 1 THEN arrival_delay ELSE 0 END), 0)::BIGINT AS delayed_arr_delay_sum,
            COALESCE(SUM(CASE WHEN departure_delay IS NOT NULL THEN departure_delay ELSE 0 END), 0)::BIGINT AS dep_delay_sum,
            SUM(CASE WHEN departure_delay IS NOT NULL THEN 1 ELSE 0 END)::BIGINT AS dep_delay_count,
            SUM(air_system_delay)::BIGINT AS air_system_delay_sum,
            SUM(security_delay)::BIGINT AS security_delay_sum,
            SUM(airline_delay)::BIGINT AS airline_delay_sum,
            SUM(late_aircraft_delay)::BIGINT AS late_aircraft_delay_sum,
            SUM(weather_delay)::BIGINT AS weather_delay_sum,
            SUM(CASE WHEN cancellation_reason = 'A' THEN 1 ELSE 0 END)::BIGINT AS cancel_a,
            SUM(CASE WHEN cancellation_reason = 'B' THEN 1 ELSE 0 END)::BIGINT AS cancel_b,
            SUM(CASE WHEN cancellation_reason = 'C' THEN 1 ELSE 0 END)::BIGINT AS cancel_c,
            SUM(CASE WHEN cancellation_reason = 'D' THEN 1 ELSE 0 END)::BIGINT AS cancel_d
        FROM flights_fact
        GROUP BY month, day_of_week, dep_hour, airline, dest_airport, origin_state
        ORDER BY month, airline, dest_airport, dep_hour;
    """)
    cube_dest_rows = int((con.execute("SELECT COUNT(*) FROM cube_dest").fetchone() or (0,))[0])
    print(f"[etl] Built cube_dest ({cube_dest_rows:,} rows) in {time.perf_counter() - step:.2f}s", flush=True)

    # Cube 3: Origin-Destination routes cube
    step = time.perf_counter()
    con.execute("""
        CREATE TABLE cube_routes AS
        SELECT
            month,
            airline,
            origin_airport,
            dest_airport,
            origin_state,
            COUNT(*)::BIGINT AS flight_count,
            SUM(CASE WHEN cancelled = 0 AND diverted = 0 AND arrival_delay IS NOT NULL THEN 1 ELSE 0 END)::BIGINT AS operated_count,
            SUM(is_delayed_15)::BIGINT AS delayed_15_count,
            SUM(cancelled)::BIGINT AS cancelled_count,
            COALESCE(SUM(CASE WHEN arrival_delay IS NOT NULL THEN arrival_delay ELSE 0 END), 0)::BIGINT AS arr_delay_sum,
            SUM(CASE WHEN arrival_delay IS NOT NULL THEN 1 ELSE 0 END)::BIGINT AS arr_delay_count,
            COALESCE(SUM(distance), 0)::BIGINT AS distance_sum
        FROM flights_fact
        GROUP BY month, airline, origin_airport, dest_airport, origin_state
        ORDER BY origin_airport, dest_airport, month;
    """)
    cube_routes_rows = int((con.execute("SELECT COUNT(*) FROM cube_routes").fetchone() or (0,))[0])
    print(f"[etl] Built cube_routes ({cube_routes_rows:,} rows) in {time.perf_counter() - step:.2f}s", flush=True)

    # Cube 4: Ultra-compact overview cube (~23K rows, ~250x compression)
    step = time.perf_counter()
    con.execute("""
        CREATE TABLE cube_overview AS
        SELECT
            month,
            day_of_week,
            dep_hour,
            airline,
            SUM(flight_count)::BIGINT AS flight_count,
            SUM(operated_count)::BIGINT AS operated_count,
            SUM(delayed_15_count)::BIGINT AS delayed_15_count,
            SUM(cancelled_count)::BIGINT AS cancelled_count,
            SUM(diverted_count)::BIGINT AS diverted_count,
            SUM(arr_delay_sum)::BIGINT AS arr_delay_sum,
            SUM(arr_delay_count)::BIGINT AS arr_delay_count,
            SUM(delayed_arr_delay_sum)::BIGINT AS delayed_arr_delay_sum,
            SUM(dep_delay_sum)::BIGINT AS dep_delay_sum,
            SUM(dep_delay_count)::BIGINT AS dep_delay_count,
            SUM(air_system_delay_sum)::BIGINT AS air_system_delay_sum,
            SUM(security_delay_sum)::BIGINT AS security_delay_sum,
            SUM(airline_delay_sum)::BIGINT AS airline_delay_sum,
            SUM(late_aircraft_delay_sum)::BIGINT AS late_aircraft_delay_sum,
            SUM(weather_delay_sum)::BIGINT AS weather_delay_sum,
            SUM(cancel_a)::BIGINT AS cancel_a,
            SUM(cancel_b)::BIGINT AS cancel_b,
            SUM(cancel_c)::BIGINT AS cancel_c,
            SUM(cancel_d)::BIGINT AS cancel_d
        FROM cube_main
        GROUP BY month, day_of_week, dep_hour, airline
        ORDER BY month, airline, dep_hour;
    """)
    cube_overview_rows = int((con.execute("SELECT COUNT(*) FROM cube_overview").fetchone() or (0,))[0])
    print(f"[etl] Built cube_overview ({cube_overview_rows:,} rows) in {time.perf_counter() - step:.2f}s", flush=True)

    # Pre-compute unfiltered distribution & EDA cache for instant (<2ms, ~0MB RAM) response on Render Free Tier
    step = time.perf_counter()
    _build_default_eda_cache(con)
    print(f"[etl] Built cache_defaults (EDA + distribution) in {time.perf_counter() - step:.2f}s", flush=True)

    con.execute("ANALYZE;")
    con.execute("CHECKPOINT;")
    return {
        "cube_overview_rows": cube_overview_rows,
        "cube_main_rows": cube_main_rows,
        "cube_dest_rows": cube_dest_rows,
        "cube_routes_rows": cube_routes_rows,
    }


def _build_default_eda_cache(con: duckdb.DuckDBPyConnection) -> None:
    """Pre-materialize unfiltered histogram, airline boxplot, descriptive stats, outliers, and correlation matrix."""
    con.execute("DROP TABLE IF EXISTS cache_defaults;")
    con.execute("CREATE TABLE cache_defaults (cache_key VARCHAR PRIMARY KEY, payload VARCHAR);")

    # 1. Distribution (Histogram + Airline Boxplot)
    hist_rows = con.execute("""
        SELECT
            CASE
                WHEN arrival_delay < -30 THEN -45
                WHEN arrival_delay >= 150 THEN 150
                ELSE CAST(FLOOR(arrival_delay / 15.0) * 15 AS INTEGER)
            END AS bin_start,
            COUNT(*)::BIGINT AS cnt
        FROM flights_fact
        WHERE arrival_delay IS NOT NULL
        GROUP BY 1
        ORDER BY 1
    """).fetchall()
    histogram = []
    for bin_start, cnt in hist_rows:
        b = int(bin_start)
        label = "<-30" if b < -30 else ("≥150" if b >= 150 else f"{b}..{b+14}")
        histogram.append({"bin_start": b, "label": label, "count": int(cnt), "is_delayed_zone": b >= 15})

    box_rows = con.execute("""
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
            WHERE t.arrival_delay IS NOT NULL
            GROUP BY t.airline, a.airline
        )
        SELECT
            airline, airline_name, cnt, mean_val,
            GREATEST(min_val, q1 - 1.5 * (q3 - q1)), q1, med, q3,
            LEAST(max_val, q3 + 1.5 * (q3 - q1)), min_val, max_val
        FROM stats
        ORDER BY med DESC, q3 DESC
    """).fetchall()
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
    dist_payload = {"histogram": histogram, "boxplot": boxplot}
    con.execute("INSERT INTO cache_defaults VALUES (?, ?)", ["distribution", json.dumps(dist_payload)])

    # 2. Full EDA (Descriptive stats + IQR Outliers + 7x7 Correlation + Data Quality)
    total_rows = int((con.execute("SELECT COUNT(*) FROM flights_fact").fetchone() or (0,))[0])
    numeric_vars = [
        ("arrival_delay", "Arrival Delay (mnt)"),
        ("departure_delay", "Departure Delay (mnt)"),
        ("taxi_out", "Taxi Out (mnt)"),
        ("taxi_in", "Taxi In (mnt)"),
        ("distance", "Jarak Tempuh (mil)"),
        ("scheduled_time", "Durasi Terjadwal (mnt)"),
        ("elapsed_time", "Durasi Aktual (mnt)"),
    ]
    desc_stats, outliers = [], []
    for col, label in numeric_vars:
        row = con.execute(f"""
            WITH q AS (
                SELECT
                    COUNT({col})::BIGINT AS valid_cnt,
                    AVG({col}) AS mean_v,
                    STDDEV_SAMP({col}) AS std_v,
                    MIN({col}) AS min_v,
                    QUANTILE_CONT({col}, 0.25) AS q1,
                    QUANTILE_CONT({col}, 0.50) AS med,
                    QUANTILE_CONT({col}, 0.75) AS q3,
                    QUANTILE_CONT({col}, 0.95) AS p95,
                    QUANTILE_CONT({col}, 0.99) AS p99,
                    MAX({col}) AS max_v
                FROM flights_fact
            )
            SELECT
                q.*,
                (
                    SELECT COUNT(*)::BIGINT
                    FROM flights_fact
                    WHERE {col} IS NOT NULL
                    AND ({col} < (q.q1 - 1.5 * (q.q3 - q.q1)) OR {col} > (q.q3 + 1.5 * (q.q3 - q.q1)))
                ) AS outlier_cnt
            FROM q
        """).fetchone()
        if not row or int(row[0] or 0) == 0:
            continue
        valid_cnt = int(row[0])
        missing_cnt = max(0, total_rows - valid_cnt)
        q1, med, q3 = _safe_float(row[4], 2), _safe_float(row[5], 2), _safe_float(row[6], 2)
        iqr = round(q3 - q1, 2)
        desc_stats.append({
            "column": col, "label": label, "count": valid_cnt,
            "missing_count": missing_cnt, "missing_pct": _pct(missing_cnt, total_rows),
            "mean": _safe_float(row[1], 2), "std": _safe_float(row[2], 2),
            "min": _safe_float(row[3], 1), "q25": q1, "median": med, "q75": q3,
            "p95": _safe_float(row[7], 1), "p99": _safe_float(row[8], 1), "max": _safe_float(row[9], 1),
        })
        outliers.append({
            "column": col, "label": label, "q1": q1, "q3": q3, "iqr": iqr,
            "lower_fence": round(q1 - 1.5 * iqr, 2), "upper_fence": round(q3 + 1.5 * iqr, 2),
            "outlier_count": int(row[10] or 0), "outlier_pct": _pct(int(row[10] or 0), valid_cnt),
            "extreme_max": _safe_float(row[9], 1),
        })

    corr_vars = [
        ("arrival_delay", "Arr Delay"), ("departure_delay", "Dep Delay"),
        ("taxi_out", "Taxi Out"), ("taxi_in", "Taxi In"),
        ("distance", "Jarak"), ("scheduled_time", "Durasi"), ("dep_hour", "Jam Berangkat"),
    ]
    pair_exprs, pair_indices = [], []
    for i in range(len(corr_vars)):
        for j in range(i, len(corr_vars)):
            pair_exprs.append("1.0::DOUBLE" if i == j else f"CORR({corr_vars[i][0]}::DOUBLE, {corr_vars[j][0]}::DOUBLE)")
            pair_indices.append((i, j))
    corr_row = con.execute(f"SELECT {', '.join(pair_exprs)} FROM flights_fact").fetchone() or tuple([0.0] * len(pair_exprs))
    matrix = [[0.0] * len(corr_vars) for _ in range(len(corr_vars))]
    for val, (i, j) in zip(corr_row, pair_indices):
        r_val = _safe_float(val, 3)
        matrix[i][j] = r_val
        matrix[j][i] = r_val

    q_row = con.execute("""
        SELECT
            SUM(CASE WHEN arrival_delay IS NULL THEN 1 ELSE 0 END)::BIGINT,
            SUM(CASE WHEN departure_delay IS NULL THEN 1 ELSE 0 END)::BIGINT,
            SUM(CASE WHEN taxi_out IS NULL THEN 1 ELSE 0 END)::BIGINT,
            SUM(CASE WHEN cancelled = 1 THEN 1 ELSE 0 END)::BIGINT,
            SUM(CASE WHEN diverted = 1 THEN 1 ELSE 0 END)::BIGINT,
            SUM(CASE WHEN origin_state = 'OTHER' THEN 1 ELSE 0 END)::BIGINT
        FROM flights_fact
    """).fetchone() or (0, 0, 0, 0, 0, 0)

    eda_payload = {
        "data_quality": {
            "total_rows": total_rows,
            "missing_arrival_delay": int(q_row[0] or 0),
            "missing_departure_delay": int(q_row[1] or 0),
            "missing_taxi_out": int(q_row[2] or 0),
            "cancelled_rows": int(q_row[3] or 0),
            "diverted_rows": int(q_row[4] or 0),
            "non_iata_october_rows": int(q_row[5] or 0),
            "note": "Nilai kosong pada ARRIVAL_DELAY mayoritas berasal dari penerbangan yang dibatalkan atau dialihkan (sesuai definisi U.S. DOT).",
        },
        "descriptive_stats": desc_stats,
        "outliers": outliers,
        "correlation": {"labels": [v[1] for v in corr_vars], "columns": [v[0] for v in corr_vars], "matrix": matrix},
        "distribution": dist_payload,
    }
    con.execute("INSERT INTO cache_defaults VALUES (?, ?)", ["eda", json.dumps(eda_payload)])


def build_database(force: bool = True) -> dict:
    t0 = time.perf_counter()
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)

    flights_src = _source_expr("flights")
    airlines_src = _source_expr("airlines")
    airports_src = _source_expr("airports")

    tmp_db = DB_PATH.with_suffix(".duckdb.building")
    if tmp_db.exists():
        tmp_db.unlink()

    print(f"[etl] Building optimized DuckDB OLAP database at {DB_PATH}", flush=True)
    con = duckdb.connect(str(tmp_db))
    _configure_con(con)

    # 1. Dimension tables
    step = time.perf_counter()
    con.execute(f"""
        CREATE TABLE dim_airlines AS
        SELECT
            TRIM(CAST(IATA_CODE AS VARCHAR)) AS iata_code,
            TRIM(CAST(AIRLINE AS VARCHAR)) AS airline
        FROM {airlines_src}
        ORDER BY iata_code;
    """)
    con.execute(f"""
        CREATE TABLE dim_airports AS
        SELECT
            TRIM(CAST(IATA_CODE AS VARCHAR)) AS iata_code,
            TRIM(CAST(AIRPORT AS VARCHAR)) AS airport,
            TRIM(CAST(CITY AS VARCHAR)) AS city,
            TRIM(CAST(STATE AS VARCHAR)) AS state,
            TRIM(CAST(COUNTRY AS VARCHAR)) AS country,
            TRY_CAST(LATITUDE AS DOUBLE) AS latitude,
            TRY_CAST(LONGITUDE AS DOUBLE) AS longitude
        FROM {airports_src}
        ORDER BY iata_code;
    """)
    print(f"[etl] Loaded dim_airlines & dim_airports in {time.perf_counter() - step:.2f}s", flush=True)

    # 2. Sorted columnar fact table (all ~5.82M rows + EDA numeric columns + origin_state)
    step = time.perf_counter()
    con.execute(f"""
        CREATE TABLE flights_fact AS
        SELECT
            CAST(f.MONTH AS TINYINT) AS month,
            CAST(f.DAY AS TINYINT) AS day,
            CAST(f.DAY_OF_WEEK AS TINYINT) AS day_of_week,
            CAST(
                CASE
                    WHEN TRY_CAST(f.SCHEDULED_DEPARTURE AS INTEGER) IS NULL THEN 0
                    WHEN TRY_CAST(f.SCHEDULED_DEPARTURE AS INTEGER) >= 2400 THEN 0
                    WHEN TRY_CAST(f.SCHEDULED_DEPARTURE AS INTEGER) < 0 THEN 0
                    ELSE FLOOR(TRY_CAST(f.SCHEDULED_DEPARTURE AS INTEGER) / 100)
                END AS TINYINT
            ) AS dep_hour,
            TRIM(CAST(f.AIRLINE AS VARCHAR)) AS airline,
            TRIM(CAST(f.ORIGIN_AIRPORT AS VARCHAR)) AS origin_airport,
            TRIM(CAST(f.DESTINATION_AIRPORT AS VARCHAR)) AS dest_airport,
            COALESCE(ap.state, 'OTHER') AS origin_state,
            TRY_CAST(f.DEPARTURE_DELAY AS SMALLINT) AS departure_delay,
            TRY_CAST(f.ARRIVAL_DELAY AS SMALLINT) AS arrival_delay,
            TRY_CAST(f.TAXI_OUT AS SMALLINT) AS taxi_out,
            TRY_CAST(f.TAXI_IN AS SMALLINT) AS taxi_in,
            TRY_CAST(f.SCHEDULED_TIME AS SMALLINT) AS scheduled_time,
            TRY_CAST(f.ELAPSED_TIME AS SMALLINT) AS elapsed_time,
            TRY_CAST(f.AIR_TIME AS SMALLINT) AS air_time,
            TRY_CAST(f.DISTANCE AS SMALLINT) AS distance,
            CAST(COALESCE(f.CANCELLED, 0) AS TINYINT) AS cancelled,
            CAST(COALESCE(f.DIVERTED, 0) AS TINYINT) AS diverted,
            NULLIF(TRIM(CAST(f.CANCELLATION_REASON AS VARCHAR)), '') AS cancellation_reason,
            CAST(CASE WHEN COALESCE(f.CANCELLED, 0) = 0 AND COALESCE(f.DIVERTED, 0) = 0 AND TRY_CAST(f.ARRIVAL_DELAY AS INTEGER) >= 15 THEN 1 ELSE 0 END AS TINYINT) AS is_delayed_15,
            COALESCE(TRY_CAST(f.AIR_SYSTEM_DELAY AS INTEGER), 0) AS air_system_delay,
            COALESCE(TRY_CAST(f.SECURITY_DELAY AS INTEGER), 0) AS security_delay,
            COALESCE(TRY_CAST(f.AIRLINE_DELAY AS INTEGER), 0) AS airline_delay,
            COALESCE(TRY_CAST(f.LATE_AIRCRAFT_DELAY AS INTEGER), 0) AS late_aircraft_delay,
            COALESCE(TRY_CAST(f.WEATHER_DELAY AS INTEGER), 0) AS weather_delay
        FROM {flights_src} f
        LEFT JOIN dim_airports ap ON ap.iata_code = TRIM(CAST(f.ORIGIN_AIRPORT AS VARCHAR))
        ORDER BY month, airline, origin_airport, dep_hour;
    """)
    fact_rows = int((con.execute("SELECT COUNT(*) FROM flights_fact").fetchone() or (0,))[0])
    print(f"[etl] Built sorted flights_fact ({fact_rows:,} rows) in {time.perf_counter() - step:.2f}s", flush=True)

    cubes = _materialize_cubes(con)
    con.close()

    if DB_PATH.exists() and force:
        DB_PATH.unlink()
    tmp_db.replace(DB_PATH)

    total_sec = time.perf_counter() - t0
    size_mb = DB_PATH.stat().st_size / (1024 * 1024)
    summary = {
        "db_path": str(DB_PATH),
        "db_size_mb": round(size_mb, 2),
        "elapsed_sec": round(total_sec, 2),
        "flights_fact_rows": fact_rows,
        **cubes,
        "compression_ratio": round(fact_rows / max(cubes["cube_overview_rows"], 1), 1),
    }
    print(f"[etl] Done in {total_sec:.2f}s! DB size: {size_mb:.2f} MB | Summary: {summary}", flush=True)
    return summary


def ingest_clean_dataframe(clean_df: pd.DataFrame, mode: str = "append") -> dict:
    """
    Ingest a Pandas-cleaned flight DataFrame into data/flights.duckdb (append or replace),
    and immediately rematerialize all 4 OLAP cubes.
    Caller must close any read-only DuckDB connection first on Windows.
    """
    if mode not in ("append", "replace"):
        raise ValueError(f"Unsupported ingest mode: {mode}")

    t0 = time.perf_counter()
    con = duckdb.connect(str(DB_PATH))
    _configure_con(con)
    con.register("staged_clean_df", clean_df)

    select_sql = """
        SELECT
            CAST(s.MONTH AS TINYINT) AS month,
            CAST(s.DAY AS TINYINT) AS day,
            CAST(s.DAY_OF_WEEK AS TINYINT) AS day_of_week,
            CAST(s.DEP_HOUR AS TINYINT) AS dep_hour,
            TRIM(CAST(s.AIRLINE AS VARCHAR)) AS airline,
            TRIM(CAST(s.ORIGIN_AIRPORT AS VARCHAR)) AS origin_airport,
            TRIM(CAST(s.DESTINATION_AIRPORT AS VARCHAR)) AS dest_airport,
            COALESCE(ap.state, 'OTHER') AS origin_state,
            TRY_CAST(s.DEPARTURE_DELAY AS SMALLINT) AS departure_delay,
            TRY_CAST(s.ARRIVAL_DELAY AS SMALLINT) AS arrival_delay,
            TRY_CAST(s.TAXI_OUT AS SMALLINT) AS taxi_out,
            TRY_CAST(s.TAXI_IN AS SMALLINT) AS taxi_in,
            TRY_CAST(s.SCHEDULED_TIME AS SMALLINT) AS scheduled_time,
            TRY_CAST(s.ELAPSED_TIME AS SMALLINT) AS elapsed_time,
            TRY_CAST(s.AIR_TIME AS SMALLINT) AS air_time,
            TRY_CAST(s.DISTANCE AS SMALLINT) AS distance,
            CAST(s.CANCELLED AS TINYINT) AS cancelled,
            CAST(s.DIVERTED AS TINYINT) AS diverted,
            NULLIF(TRIM(CAST(s.CANCELLATION_REASON AS VARCHAR)), '') AS cancellation_reason,
            CAST(s.IS_DELAYED_15 AS TINYINT) AS is_delayed_15,
            CAST(s.AIR_SYSTEM_DELAY AS INTEGER) AS air_system_delay,
            CAST(s.SECURITY_DELAY AS INTEGER) AS security_delay,
            CAST(s.AIRLINE_DELAY AS INTEGER) AS airline_delay,
            CAST(s.LATE_AIRCRAFT_DELAY AS INTEGER) AS late_aircraft_delay,
            CAST(s.WEATHER_DELAY AS INTEGER) AS weather_delay
        FROM staged_clean_df s
        LEFT JOIN dim_airports ap ON ap.iata_code = TRIM(CAST(s.ORIGIN_AIRPORT AS VARCHAR))
    """

    if mode == "replace":
        con.execute("DROP TABLE IF EXISTS flights_fact;")
        con.execute(f"CREATE TABLE flights_fact AS {select_sql} ORDER BY month, airline, origin_airport, dep_hour;")
    else:
        con.execute(f"INSERT INTO flights_fact {select_sql};")

    fact_rows = int((con.execute("SELECT COUNT(*) FROM flights_fact").fetchone() or (0,))[0])
    cubes = _materialize_cubes(con)
    con.unregister("staged_clean_df")
    con.close()

    return {
        "mode": mode,
        "elapsed_sec": round(time.perf_counter() - t0, 2),
        "flights_fact_rows": fact_rows,
        **cubes,
        "compression_ratio": round(fact_rows / max(cubes["cube_overview_rows"], 1), 1),
    }


if __name__ == "__main__":
    build_database(force=True)
