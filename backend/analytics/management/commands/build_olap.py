from django.core.management.base import BaseCommand
import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent.parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from etl import build_database


class Command(BaseCommand):
    help = "Build optimized DuckDB analytical database & OLAP cubes from 2015 U.S. DOT flight data."

    def handle(self, *args, **options):
        self.stdout.write(self.style.MIGRATE_HEADING("Starting DuckDB OLAP ETL Pipeline..."))
        summary = build_database(force=True)
        self.stdout.write(
            self.style.SUCCESS(
                f"OLAP database ready: {summary['flights_fact_rows']:,} rows -> "
                f"cube_main {summary['cube_main_rows']:,} rows "
                f"({summary['compression_ratio']}x compression, {summary['db_size_mb']} MB, {summary['elapsed_sec']}s)"
            )
        )
