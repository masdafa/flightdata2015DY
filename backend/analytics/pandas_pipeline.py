"""
Pandas Data Cleaning Pipeline & PDF/CSV Report Export Engine.
Implements Rubric #1 (Pandas cleaning: duplicates, missing values, data types)
and Rubric #7 (CSV & PDF report export).
"""

from __future__ import annotations

import io
from datetime import datetime
from typing import Any

import pandas as pd
from fpdf import FPDF


EXPECTED_COLUMNS = [
    "YEAR",
    "MONTH",
    "DAY",
    "DAY_OF_WEEK",
    "AIRLINE",
    "ORIGIN_AIRPORT",
    "DESTINATION_AIRPORT",
    "SCHEDULED_DEPARTURE",
    "DEPARTURE_DELAY",
    "TAXI_OUT",
    "SCHEDULED_TIME",
    "ELAPSED_TIME",
    "AIR_TIME",
    "DISTANCE",
    "TAXI_IN",
    "ARRIVAL_DELAY",
    "DIVERTED",
    "CANCELLED",
    "CANCELLATION_REASON",
    "AIR_SYSTEM_DELAY",
    "SECURITY_DELAY",
    "AIRLINE_DELAY",
    "LATE_AIRCRAFT_DELAY",
    "WEATHER_DELAY",
]

COLUMN_ALIASES = {
    "DEST_AIRPORT": "DESTINATION_AIRPORT",
    "ORIGIN": "ORIGIN_AIRPORT",
    "DEST": "DESTINATION_AIRPORT",
    "CARRIER": "AIRLINE",
    "DEP_DELAY": "DEPARTURE_DELAY",
    "ARR_DELAY": "ARRIVAL_DELAY",
}


def clean_flights_dataframe(df_raw: pd.DataFrame) -> tuple[pd.DataFrame, dict[str, Any]]:
    """
    Standard Pandas cleaning pipeline for U.S. DOT Flight Delays CSV uploads:
      1. Normalisasi nama kolom & alias
      2. Deteksi & penghapusan baris duplikat (drop_duplicates)
      3. Penanganan missing values (imputasi 0 untuk komponen delay & flag, hapus baris tanpa kunci utama)
      4. Validasi & konversi tipe data (numerik, string IATA uppercase, ekstraksi dep_hour 0..23)
    """
    df = df_raw.copy()
    rows_raw = int(len(df))

    # 1. Normalize column names
    df.columns = [str(c).strip().upper().replace(" ", "_") for c in df.columns]
    df = df.rename(columns={k: v for k, v in COLUMN_ALIASES.items() if k in df.columns and v not in df.columns})

    required_min = {"AIRLINE", "ORIGIN_AIRPORT", "DESTINATION_AIRPORT"}
    missing_req = required_min - set(df.columns)
    if missing_req:
        raise ValueError(
            f"Kolom wajib tidak ditemukan pada CSV: {', '.join(sorted(missing_req))}. "
            "Gunakan format Kaggle 2015 Flight Delays (minimal kolom AIRLINE, ORIGIN_AIRPORT, DESTINATION_AIRPORT, MONTH, ARRIVAL_DELAY)."
        )

    dtypes_before = {col: str(dtype) for col, dtype in df.dtypes.items()}
    missing_before_map = {col: int(cnt) for col, cnt in df.isna().sum().items() if int(cnt) > 0}
    total_missing_before = int(sum(missing_before_map.values()))

    # 2. Remove exact duplicates
    duplicates_removed = int(df.duplicated().sum())
    if duplicates_removed > 0:
        df = df.drop_duplicates().reset_index(drop=True)

    # 3. Ensure optional columns exist with sensible defaults
    defaults: dict[str, Any] = {
        "YEAR": 2015,
        "MONTH": 1,
        "DAY": 1,
        "DAY_OF_WEEK": 1,
        "SCHEDULED_DEPARTURE": "1200",
        "DEPARTURE_DELAY": pd.NA,
        "ARRIVAL_DELAY": pd.NA,
        "TAXI_OUT": pd.NA,
        "TAXI_IN": pd.NA,
        "SCHEDULED_TIME": pd.NA,
        "ELAPSED_TIME": pd.NA,
        "AIR_TIME": pd.NA,
        "DISTANCE": 500,
        "CANCELLED": 0,
        "DIVERTED": 0,
        "CANCELLATION_REASON": None,
        "AIR_SYSTEM_DELAY": 0,
        "SECURITY_DELAY": 0,
        "AIRLINE_DELAY": 0,
        "LATE_AIRCRAFT_DELAY": 0,
        "WEATHER_DELAY": 0,
    }
    for col, default_val in defaults.items():
        if col not in df.columns:
            df[col] = default_val

    # 4. Clean string keys & drop rows missing critical keys
    for col in ("AIRLINE", "ORIGIN_AIRPORT", "DESTINATION_AIRPORT"):
        df[col] = df[col].astype("string").str.strip().str.upper()

    before_key_drop = len(df)
    df = df.dropna(subset=["AIRLINE", "ORIGIN_AIRPORT", "DESTINATION_AIRPORT"])
    df = df[
        (df["AIRLINE"] != "")
        & (df["ORIGIN_AIRPORT"] != "")
        & (df["DESTINATION_AIRPORT"] != "")
    ].copy()
    dropped_invalid_keys = int(before_key_drop - len(df))

    # 5. Type conversions & range validation
    int_fill_cols = {
        "YEAR": (2015, 2000, 2030),
        "MONTH": (1, 1, 12),
        "DAY": (1, 1, 31),
        "DAY_OF_WEEK": (1, 1, 7),
        "CANCELLED": (0, 0, 1),
        "DIVERTED": (0, 0, 1),
        "DISTANCE": (0, 0, 10000),
    }
    type_conversions: list[dict[str, str]] = []
    for col, (fill_val, lo, hi) in int_fill_cols.items():
        old_dt = dtypes_before.get(col, "added")
        df[col] = pd.to_numeric(df[col], errors="coerce").fillna(fill_val).clip(lo, hi).astype("int64")
        type_conversions.append({"column": col, "from": old_dt, "to": "int64"})

    delay_component_cols = [
        "AIR_SYSTEM_DELAY",
        "SECURITY_DELAY",
        "AIRLINE_DELAY",
        "LATE_AIRCRAFT_DELAY",
        "WEATHER_DELAY",
    ]
    for col in delay_component_cols:
        old_dt = dtypes_before.get(col, "added")
        df[col] = pd.to_numeric(df[col], errors="coerce").fillna(0).clip(lower=0).astype("int64")
        type_conversions.append({"column": col, "from": old_dt, "to": "int64 (NaN -> 0)"})

    nullable_num_cols = [
        "DEPARTURE_DELAY",
        "ARRIVAL_DELAY",
        "TAXI_OUT",
        "TAXI_IN",
        "SCHEDULED_TIME",
        "ELAPSED_TIME",
        "AIR_TIME",
    ]
    for col in nullable_num_cols:
        old_dt = dtypes_before.get(col, "added")
        df[col] = pd.to_numeric(df[col], errors="coerce")
        type_conversions.append({"column": col, "from": old_dt, "to": "float64 (nullable)"})

    # Extract dep_hour (0..23) from SCHEDULED_DEPARTURE (HHMM)
    sched_num = pd.to_numeric(df["SCHEDULED_DEPARTURE"], errors="coerce").fillna(1200)
    dep_hour = (sched_num // 100).where(sched_num < 2400, 0).clip(0, 23).astype("int64")
    df["DEP_HOUR"] = dep_hour

    # Normalize cancellation reason
    df["CANCELLATION_REASON"] = (
        df["CANCELLATION_REASON"]
        .astype("string")
        .str.strip()
        .str.upper()
        .where(lambda s: s.isin(["A", "B", "C", "D"]), None)
    )

    # Derived official DOT delay flag (>= 15 min arrival delay on operated flights)
    df["IS_DELAYED_15"] = (
        (df["CANCELLED"] == 0)
        & (df["DIVERTED"] == 0)
        & (df["ARRIVAL_DELAY"].fillna(-999) >= 15)
    ).astype("int64")

    # Select standardized clean output columns
    clean_cols = [
        "MONTH",
        "DAY",
        "DAY_OF_WEEK",
        "DEP_HOUR",
        "AIRLINE",
        "ORIGIN_AIRPORT",
        "DESTINATION_AIRPORT",
        "DEPARTURE_DELAY",
        "ARRIVAL_DELAY",
        "TAXI_OUT",
        "TAXI_IN",
        "SCHEDULED_TIME",
        "ELAPSED_TIME",
        "AIR_TIME",
        "DISTANCE",
        "CANCELLED",
        "DIVERTED",
        "CANCELLATION_REASON",
        "IS_DELAYED_15",
        "AIR_SYSTEM_DELAY",
        "SECURITY_DELAY",
        "AIRLINE_DELAY",
        "LATE_AIRCRAFT_DELAY",
        "WEATHER_DELAY",
    ]
    clean_df = df[clean_cols].reset_index(drop=True)

    missing_after_map = {col: int(cnt) for col, cnt in clean_df.isna().sum().items() if int(cnt) > 0}
    handled_missing = max(0, total_missing_before - int(sum(missing_after_map.values()))) + dropped_invalid_keys

    # Build JSON-safe preview (first 10 rows)
    preview_df = clean_df.head(10).copy()
    preview_records = []
    for rec in preview_df.to_dict(orient="records"):
        clean_rec = {}
        for k, v in rec.items():
            clean_rec[k] = None if pd.isna(v) else (int(v) if isinstance(v, (int,)) else float(v) if isinstance(v, float) else str(v))
        preview_records.append(clean_rec)

    report = {
        "rows_raw": rows_raw,
        "duplicates_removed": duplicates_removed,
        "dropped_invalid_keys": dropped_invalid_keys,
        "rows_clean": int(len(clean_df)),
        "missing_before_total": total_missing_before,
        "missing_values_handled": handled_missing,
        "missing_before_by_column": dict(list(sorted(missing_before_map.items(), key=lambda kv: -kv[1]))[:12]),
        "missing_after_by_column": missing_after_map,
        "type_conversions": type_conversions[:12],
        "delayed_rate_pct": round(
            float(clean_df["IS_DELAYED_15"].sum())
            / max(1, int(((clean_df["CANCELLED"] == 0) & (clean_df["DIVERTED"] == 0)).sum()))
            * 100.0,
            2,
        ),
        "preview": preview_records,
    }
    return clean_df, report


def _ascii_safe(text: str) -> str:
    """Convert Unicode symbols to safe Latin-1 text for core PDF Helvetica font."""
    replacements = {
        "—": "-",
        "–": "-",
        "≥": ">=",
        "≤": "<=",
        "×": "x",
        "→": "->",
        "•": "-",
        "≠": "!=",
        "\u2018": "'",
        "\u2019": "'",
        "\u201c": '"',
        "\u201d": '"',
    }
    out = str(text)
    for k, v in replacements.items():
        out = out.replace(k, v)
    return out.encode("latin-1", errors="replace").decode("latin-1")


def generate_pdf_report(
    summary: dict[str, Any],
    airlines: dict[str, Any],
    airports: dict[str, Any],
    insights: dict[str, Any],
    active_filters: dict[str, Any],
) -> bytes:
    """Generate a formal Indonesian analytical PDF report using fpdf2."""
    pdf = FPDF(orientation="P", unit="mm", format="A4")
    pdf.set_auto_page_break(auto=True, margin=15)
    pdf.add_page()

    # Header Banner
    pdf.set_fill_color(15, 23, 42)
    pdf.rect(0, 0, 210, 34, "F")
    pdf.set_text_color(248, 250, 252)
    pdf.set_font("Helvetica", "B", 16)
    pdf.set_xy(12, 8)
    pdf.cell(0, 8, _ascii_safe("FlightPulse 2015 - Laporan Analitik Keterlambatan Penerbangan"))
    pdf.set_font("Helvetica", "", 9.5)
    pdf.set_xy(12, 17)
    pdf.cell(
        0,
        5,
        _ascii_safe("Dafa Naufal Yunidar | NIM: 14022300026 | Mata Kuliah: Analitik & Visualisasi Data"),
    )
    pdf.set_xy(12, 23)
    pdf.cell(
        0,
        5,
        _ascii_safe(
            f"Skenario No. 31 (U.S. DOT 2015) | Dicetak: {datetime.now().strftime('%d-%m-%Y %H:%M WIB')}"
        ),
    )

    pdf.set_text_color(15, 23, 42)
    pdf.set_y(40)

    # Filter Context
    filter_desc = ", ".join(
        f"{k}={v}" for k, v in active_filters.items() if v not in (None, "", "ALL")
    ) or "Semua Data (2015 Penuh)"
    pdf.set_font("Helvetica", "I", 9)
    pdf.set_text_color(71, 85, 105)
    pdf.cell(0, 6, _ascii_safe(f"Filter Aktif: {filter_desc}"), new_x="LMARGIN", new_y="NEXT")
    pdf.ln(2)

    # Section 1: KPI Ringkasan
    pdf.set_text_color(15, 23, 42)
    pdf.set_font("Helvetica", "B", 12)
    pdf.cell(0, 7, "1. Ringkasan Indikator Utama (KPI)", new_x="LMARGIN", new_y="NEXT")
    pdf.ln(1)

    kpi = summary.get("kpis", {})
    hl = summary.get("highlights", {})
    kpi_rows = [
        ("Total Penerbangan", f"{kpi.get('total_flights', 0):,}".replace(",", ".")),
        ("Penerbangan Beroperasi", f"{kpi.get('operated_flights', 0):,}".replace(",", ".")),
        ("Tingkat Keterlambatan (>=15 mnt)", f"{kpi.get('delay_rate_pct', 0):.2f}% ({kpi.get('delayed_flights', 0):,} flight)".replace(",", ".")),
        ("Rata-rata Arrival Delay (Semua / Yg Telat)", f"{kpi.get('avg_arrival_delay', 0):.2f} mnt / {kpi.get('avg_delay_when_delayed', 0):.2f} mnt"),
        ("Tingkat Pembatalan", f"{kpi.get('cancel_rate_pct', 0):.2f}% ({kpi.get('cancelled_flights', 0):,} flight)".replace(",", ".")),
        (
            "Maskapai Delay Tertinggi",
            f"{hl['worst_airline']['airline_code']} - {hl['worst_airline']['airline_name']} ({hl['worst_airline']['delay_rate_pct']:.1f}%)"
            if hl.get("worst_airline")
            else "-",
        ),
        (
            "Bandara Asal Delay Tertinggi",
            f"{hl['worst_airport']['iata_code']} - {hl['worst_airport']['city']} ({hl['worst_airport']['delay_rate_pct']:.1f}%)"
            if hl.get("worst_airport")
            else "-",
        ),
        (
            "Jam Risiko Tertinggi vs Teraman",
            f"{hl['peak_risk_hour']['dep_hour']:02d}:00 ({hl['peak_risk_hour']['delay_rate_pct']:.1f}%) vs {hl['safest_hour']['dep_hour']:02d}:00 ({hl['safest_hour']['delay_rate_pct']:.1f}%)"
            if hl.get("peak_risk_hour") and hl.get("safest_hour")
            else "-",
        ),
    ]

    pdf.set_font("Helvetica", "", 9.5)
    for label, val in kpi_rows:
        pdf.set_fill_color(241, 245, 249)
        pdf.cell(72, 6.5, _ascii_safe(label), border=1, fill=True)
        pdf.cell(114, 6.5, _ascii_safe(val), border=1, new_x="LMARGIN", new_y="NEXT")

    pdf.ln(5)

    # Section 2: Top 8 Airlines
    pdf.set_font("Helvetica", "B", 12)
    pdf.cell(0, 7, "2. Peringkat Keterlambatan per Maskapai (Top 8)", new_x="LMARGIN", new_y="NEXT")
    pdf.ln(1)
    pdf.set_font("Helvetica", "B", 8.5)
    pdf.set_fill_color(30, 41, 59)
    pdf.set_text_color(255, 255, 255)
    headers = [("Kode", 16), ("Maskapai", 70), ("Total Flight", 30), ("Delay >=15m", 26), ("Avg Delay", 24), ("Batal (%)", 20)]
    for h_text, w in headers:
        pdf.cell(w, 6.5, h_text, border=1, fill=True, align="C")
    pdf.ln()

    pdf.set_text_color(15, 23, 42)
    pdf.set_font("Helvetica", "", 8.5)
    for row in (airlines.get("items") or [])[:8]:
        pdf.cell(16, 6, _ascii_safe(row["airline_code"]), border=1, align="C")
        pdf.cell(70, 6, _ascii_safe(row["airline_name"][:34]), border=1)
        pdf.cell(30, 6, f"{row['total_flights']:,}".replace(",", "."), border=1, align="R")
        pdf.cell(26, 6, f"{row['delay_rate_pct']:.2f}%", border=1, align="R")
        pdf.cell(24, 6, f"{row['avg_arrival_delay']:.1f} mnt", border=1, align="R")
        pdf.cell(20, 6, f"{row['cancel_rate_pct']:.2f}%", border=1, align="R", new_x="LMARGIN", new_y="NEXT")

    pdf.ln(5)

    # Section 3: Top 8 Airports
    pdf.set_font("Helvetica", "B", 12)
    pdf.cell(0, 7, "3. Top 8 Bandara dengan Rasio Keterlambatan Tertinggi", new_x="LMARGIN", new_y="NEXT")
    pdf.ln(1)
    pdf.set_font("Helvetica", "B", 8.5)
    pdf.set_fill_color(30, 41, 59)
    pdf.set_text_color(255, 255, 255)
    apt_headers = [("IATA", 16), ("Bandara & Kota", 82), ("State", 16), ("Volume", 26), ("Delay >=15m", 24), ("Avg Delay", 22)]
    for h_text, w in apt_headers:
        pdf.cell(w, 6.5, h_text, border=1, fill=True, align="C")
    pdf.ln()

    pdf.set_text_color(15, 23, 42)
    pdf.set_font("Helvetica", "", 8.5)
    for row in (airports.get("items") or [])[:8]:
        pdf.cell(16, 6, _ascii_safe(row["iata_code"]), border=1, align="C")
        pdf.cell(82, 6, _ascii_safe(f"{row['city']} - {row['airport_name']}"[:42]), border=1)
        pdf.cell(16, 6, _ascii_safe(row.get("state") or "-"), border=1, align="C")
        pdf.cell(26, 6, f"{row['total_flights']:,}".replace(",", "."), border=1, align="R")
        pdf.cell(24, 6, f"{row['delay_rate_pct']:.2f}%", border=1, align="R")
        pdf.cell(22, 6, f"{row['avg_arrival_delay']:.1f} mnt", border=1, align="R", new_x="LMARGIN", new_y="NEXT")

    pdf.ln(5)

    # Section 4: 5 Temuan & Rekomendasi (Bahasa Korelasional)
    pdf.set_x(pdf.l_margin)
    pdf.set_font("Helvetica", "B", 12)
    pdf.cell(pdf.epw, 7, "4. Temuan Analitik Utama & Rekomendasi (Berbasis Korelasi)", new_x="LMARGIN", new_y="NEXT")
    pdf.ln(1)
    for idx, item in enumerate(insights.get("findings") or [], start=1):
        pdf.set_x(pdf.l_margin)
        pdf.set_font("Helvetica", "B", 9.5)
        pdf.set_text_color(14, 116, 144)
        pdf.multi_cell(
            pdf.epw,
            5.5,
            _ascii_safe(f"{idx}. {item['title']} ({item['metric_highlight']})"),
            new_x="LMARGIN",
            new_y="NEXT",
        )
        pdf.set_x(pdf.l_margin)
        pdf.set_font("Helvetica", "", 9)
        pdf.set_text_color(30, 41, 59)
        pdf.multi_cell(
            pdf.epw,
            5,
            _ascii_safe(f"Temuan: {item['finding']}"),
            new_x="LMARGIN",
            new_y="NEXT",
        )
        pdf.set_x(pdf.l_margin)
        pdf.set_font("Helvetica", "I", 8.8)
        pdf.set_text_color(71, 85, 105)
        pdf.multi_cell(
            pdf.epw,
            5,
            _ascii_safe(f"Rekomendasi: {item['recommendation']}"),
            new_x="LMARGIN",
            new_y="NEXT",
        )
        pdf.ln(2)

    return bytes(pdf.output())
