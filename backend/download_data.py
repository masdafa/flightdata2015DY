"""
Download the official 2015 U.S. DOT Flight Delays and Cancellations dataset
(Kaggle: usdot/flight-delays, ~5.82 million rows).

Sources attempted in order:
1. Local files already in data/raw/ (flights.parquet or flights.csv + airlines + airports)
2. Hugging Face Hub mirror: hsanchezp/us-dot-flight-delays-2015 (Parquet format - fast & compact)
3. Figshare public mirror (DOI 10.6084/m9.figshare.9820139) + public DOT lookup tables
"""

from __future__ import annotations

import json
import os
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
RAW_DIR = ROOT_DIR / "data" / "raw"
RAW_DIR.mkdir(parents=True, exist_ok=True)

USER_AGENT = "FlightDelayDashboard/1.0 (Python urllib)"


def http_get_json(url: str, timeout: int = 20) -> dict | list:
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8"))


def download_file(url: str, dest: Path, label: str | None = None) -> Path:
    label = label or dest.name
    tmp_dest = dest.with_suffix(dest.suffix + ".part")
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    start = time.time()
    print(f"[download] Fetching {label} -> {dest.name} ...", flush=True)
    with urllib.request.urlopen(req, timeout=120) as resp:
        total = int(resp.headers.get("Content-Length", "0") or 0)
        downloaded = 0
        last_report = start
        chunk_size = 1024 * 1024  # 1 MB
        with open(tmp_dest, "wb") as f:
            while True:
                chunk = resp.read(chunk_size)
                if not chunk:
                    break
                f.write(chunk)
                downloaded += len(chunk)
                now = time.time()
                if now - last_report >= 2.0 or (total and downloaded >= total):
                    mb = downloaded / (1024 * 1024)
                    if total > 0:
                        pct = (downloaded / total) * 100
                        tot_mb = total / (1024 * 1024)
                        print(
                            f"  {label}: {mb:.1f} / {tot_mb:.1f} MB ({pct:.1f}%)",
                            flush=True,
                        )
                    else:
                        print(f"  {label}: {mb:.1f} MB downloaded", flush=True)
                    last_report = now
    tmp_dest.replace(dest)
    elapsed = time.time() - start
    size_mb = dest.stat().st_size / (1024 * 1024)
    print(f"[download] Completed {dest.name} ({size_mb:.2f} MB in {elapsed:.1f}s)", flush=True)
    return dest


def has_local_dataset() -> bool:
    has_flights = (RAW_DIR / "flights.parquet").exists() or (RAW_DIR / "flights.csv").exists()
    has_airlines = (RAW_DIR / "airlines.parquet").exists() or (RAW_DIR / "airlines.csv").exists()
    has_airports = (RAW_DIR / "airports.parquet").exists() or (RAW_DIR / "airports.csv").exists()
    return has_flights and has_airlines and has_airports


def try_huggingface_repos() -> bool:
    """Try downloading 2015 U.S. DOT flight delays from public Hugging Face dataset mirrors."""
    candidate_repos = [
        "hsanchezp/us-dot-flight-delays-2015",
    ]
    # Also search Hugging Face dynamically if primary repo is unavailable
    try:
        search_url = "https://huggingface.co/api/datasets?search=flight-delays-2015&limit=10"
        results = http_get_json(search_url)
        for item in results:
            repo_id = item.get("id")
            if repo_id and repo_id not in candidate_repos:
                candidate_repos.append(repo_id)
    except Exception as exc:
        print(f"[hf] Search warning: {exc}", flush=True)

    for repo_id in candidate_repos:
        print(f"[hf] Inspecting dataset repo: {repo_id}", flush=True)
        try:
            tree = http_get_json(
                f"https://huggingface.co/api/datasets/{repo_id}/tree/main",
                timeout=20,
            )
        except Exception as exc:
            print(f"[hf] Could not read {repo_id}: {exc}", flush=True)
            continue

        # Recursively check subdirectories if needed (e.g., data/)
        all_files = []
        for entry in tree:
            if entry.get("type") == "file":
                all_files.append(entry)
            elif entry.get("type") == "directory":
                sub_path = entry["path"]
                try:
                    sub_tree = http_get_json(
                        f"https://huggingface.co/api/datasets/{repo_id}/tree/main/{sub_path}",
                        timeout=20,
                    )
                    all_files.extend([e for e in sub_tree if e.get("type") == "file"])
                except Exception:
                    pass

        file_map = {Path(e["path"]).name.lower(): e["path"] for e in all_files}
        print(f"[hf] Found files in {repo_id}: {list(file_map.keys())}", flush=True)

        targets = [
            ("flights", ["flights.parquet", "flights.csv"]),
            ("airlines", ["airlines.parquet", "airlines.csv"]),
            ("airports", ["airports.parquet", "airports.csv"]),
        ]
        matched: dict[str, str] = {}
        for key, names in targets:
            for name in names:
                if name in file_map:
                    matched[key] = file_map[name]
                    break

        if "flights" not in matched:
            continue

        for key, remote_path in matched.items():
            ext = Path(remote_path).suffix.lower()
            dest = RAW_DIR / f"{key}{ext}"
            if dest.exists() and dest.stat().st_size > 1000:
                print(f"[hf] Already exists: {dest.name}", flush=True)
                continue
            url = f"https://huggingface.co/datasets/{repo_id}/resolve/main/{remote_path}"
            download_file(url, dest, label=f"{repo_id}/{remote_path}")

        if has_local_dataset():
            return True

    return False


def try_figshare_and_github_lookups() -> bool:
    """Fallback: download flights.csv from Figshare (9820139) and airlines/airports lookup CSVs."""
    try:
        flights_dest = RAW_DIR / "flights.csv"
        if not flights_dest.exists() and not (RAW_DIR / "flights.parquet").exists():
            print("[figshare] Fetching metadata for article 9820139 ...", flush=True)
            meta = http_get_json("https://api.figshare.com/v2/articles/9820139", timeout=30)
            for f_info in meta.get("files", []):
                fname = f_info.get("name", "").lower()
                if "flight" in fname and fname.endswith(".csv"):
                    download_file(f_info["download_url"], flights_dest, label=f_info["name"])
                    break

        # Fetch airlines.csv and airports.csv from public GitHub mirrors of the Kaggle usdot/flight-delays metadata
        lookup_sources = {
            "airlines.csv": [
                "https://raw.githubusercontent.com/jpatokal/openflights/master/data/airlines.dat",
                "https://raw.githubusercontent.com/SubhiH/Flight-Delays-and-Cancellations-EDA/master/airlines.csv",
                "https://raw.githubusercontent.com/AlaaNabil98/Flight-Delays-and-Cancellation/main/airlines.csv",
            ],
            "airports.csv": [
                "https://raw.githubusercontent.com/SubhiH/Flight-Delays-and-Cancellations-EDA/master/airports.csv",
                "https://raw.githubusercontent.com/AlaaNabil98/Flight-Delays-and-Cancellation/main/airports.csv",
            ],
        }
        for target_name, urls in lookup_sources.items():
            dest = RAW_DIR / target_name
            if dest.exists() or (RAW_DIR / target_name.replace(".csv", ".parquet")).exists():
                continue
            for url in urls:
                if "openflights" in url:
                    continue
                try:
                    download_file(url, dest, label=target_name)
                    if dest.stat().st_size > 200:
                        break
                except Exception as exc:
                    print(f"[lookup] Mirror failed ({url}): {exc}", flush=True)
                    if dest.exists():
                        dest.unlink()
    except Exception as exc:
        print(f"[figshare] Failed: {exc}", flush=True)
        return False

    return (RAW_DIR / "flights.csv").exists() or (RAW_DIR / "flights.parquet").exists()


def main() -> int:
    print(f"[info] Target raw data directory: {RAW_DIR}", flush=True)
    if has_local_dataset():
        print("[info] All required dataset files already exist locally!", flush=True)
        for p in sorted(RAW_DIR.iterdir()):
            print(f"  - {p.name} ({p.stat().st_size / (1024*1024):.2f} MB)")
        return 0

    if try_huggingface_repos():
        print("[success] Downloaded real 2015 U.S. DOT dataset from Hugging Face.", flush=True)
        return 0

    if try_figshare_and_github_lookups():
        print("[success] Downloaded real 2015 U.S. DOT dataset from Figshare/mirrors.", flush=True)
        return 0

    print(
        "[error] Could not automatically download all files. "
        "You can manually download flights.csv, airlines.csv, airports.csv from "
        "https://www.kaggle.com/datasets/usdot/flight-delays into data/raw/.",
        file=sys.stderr,
    )
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
