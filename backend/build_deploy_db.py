"""Build a compact deployment DuckDB (<45 MB) for free-tier hosts like PythonAnywhere (512 MB disk).
Preserves 100% exact OLAP cubes & EDA/distribution caches of all 5,819,079 U.S. DOT 2015 flights,
plus a 40,000-row sample fact table for filtered EDA, Pandas cleaning demo, and CSV sample export.
"""

from pathlib import Path
import duckdb

ROOT = Path(__file__).resolve().parent.parent
SRC_DB = ROOT / "data" / "flights.duckdb"
OUT_DB = ROOT / "data" / "flights_deploy.duckdb"


def main():
    if OUT_DB.exists():
        OUT_DB.unlink()
    con = duckdb.connect(str(OUT_DB))
    con.execute(f"ATTACH '{SRC_DB.as_posix()}' AS src (READ_ONLY);")

    for tbl in ["dim_airlines", "dim_airports", "cube_overview", "cube_main", "cube_dest", "cube_routes", "cache_defaults"]:
        con.execute(f"CREATE TABLE {tbl} AS SELECT * FROM src.{tbl};")

    # 40,000-row sample of flights_fact (compact ~2 MB) for filtered EDA, boxplot, CSV sample & Pandas demo
    con.execute("""
        CREATE TABLE flights_fact AS
        SELECT * FROM src.flights_fact
        USING SAMPLE 40000 ROWS (reservoir, 42)
        ORDER BY month, airline, origin_airport, dep_hour;
    """)
    con.execute("ANALYZE;")
    con.execute("CHECKPOINT;")
    con.close()

    size_mb = OUT_DB.stat().st_size / (1024 * 1024)
    print(f"Built {OUT_DB.name}: {size_mb:.2f} MB")


if __name__ == "__main__":
    main()
