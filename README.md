# FlightPulse 2015 — Dashboard Keterlambatan Penerbangan (Skenario 31)

**Tugas Project MK Analitik & Visualisasi Data**
- **Nama**: Dafa Naufal Yunidar
- **NIM**: `14022300026`
- **Mata Kuliah**: Visualisasi Data
- **Skenario**: No. 31 — Dashboard Keterlambatan Penerbangan (*Kaggle: 2015 Flight Delays and Cancellations — U.S. DOT*, **5.819.079 baris**)

---

## Pemenuhan Fitur Wajib Tugas Project

| No | Fitur Wajib | Implementasi di Aplikasi |
|---|---|---|
| 1 | **Pengolahan data & pembersihan Pandas** | Menu **Admin Data** (`POST /api/admin/upload-csv` & `POST /api/admin/demo-clean`): upload CSV + pipeline pembersihan **Pandas** otomatis (hapus duplikat, tangani *missing value*, validasi/konversi tipe data, audit preview 10 baris) + integrasi impor ke DuckDB OLAP & log di Django Admin (`/admin/`). |
| 2 | **Kartu KPI (min. 4)** | **6 Kartu KPI** dinamis di Dashboard Utama (Total Penerbangan, Tingkat Keterlambatan ≥15 mnt, Tingkat Pembatalan, Maskapai Delay Tertinggi, Bandara Delay Tertinggi, Jam Risiko Tertinggi). |
| 3 | **Minimal 5 jenis grafik** | **6+ jenis grafik**: Garis/Combo (Tren Bulanan & Profil 24 Jam), Batang (Maskapai & Top 15 Bandara), **Histogram & Boxplot** (Distribusi Arrival Delay & per Maskapai), **Heatmap** (24 Jam × 7 Hari & Korelasi 7×7), **Peta Geografis Wilayah AS** (322 bandara), dan Donat (5 Kategori Penyebab DOT). |
| 4 | **Filter interaktif (periode, kategori, wilayah)** | Filter global terhubung ke seluruh visualisasi: **Periode** (Bulan, Hari, Jam), **Kategori** (14 Maskapai), dan **Wilayah** (State/Negara Bagian AS + Bandara Asal & Tujuan) serta *cross-filter* klik langsung pada grafik. |
| 5 | **Halaman EDA** | **Menu EDA** (`/api/eda`): kualitas data & missing value, tabel statistik deskriptif 7 variabel numerik, deteksi **outlier metode IQR**, histogram/boxplot distribusi, dan **matriks korelasi Pearson 7×7** interaktif. |
| 6 | **Halaman Insight** | **Menu Insight** (`/api/insights`): **5 temuan berbasis angka & rekomendasi aksi** yang secara konsisten memakai bahasa korelasional (**"berhubungan / berkorelasi / berasosiasi"**), bukan klaim kausalitas (*"menyebabkan"*). |
| 7 | **Login sederhana & Ekspor CSV/PDF** | Autentikasi **Django Auth + Token** dengan tombol **Logout**, plus ekspor **CSV** (`/api/export/csv`) dan laporan resmi **PDF** (`/api/export/pdf`). |
| 8 | **Deployment Gratis (Tanpa Kartu Kredit)** | Multi-stage `Dockerfile` + `render.yaml` Blueprint yang dioptimasi khusus untuk **Render.com Free Tier (512 MB RAM)** dengan batas RAM DuckDB (`220MB`), Gunicorn single-worker multi-thread, dan *pre-cache* EDA default (<2 ms). |

---

## Akun Login Default
| Peran | Username | Password | Hak Akses |
|---|---|---|---|
| **Mahasiswa** | `dafa` | `dafa123` | Home, Dashboard Utama, Menu EDA, Menu Insight, Optimasi Query, Ekspor CSV & PDF |
| **Admin** | `admin` | `admin123` | Seluruh menu + **Menu Admin Data** (Upload CSV + Pipeline Pandas, Unduh Dataset Mentah/Agregasi, Rebuild OLAP) + **Django Admin (`/admin/`)** |

---

## Deploy Gratis ke Render.com (100% Gratis, Tanpa Kartu Kredit)

1. **Buat repository baru di GitHub** (misalnya `flightpulse-2015`, Public atau Private) di [github.com/new](https://github.com/new) *(kosongkan tanpa README)*.
2. **Push kode proyek ke GitHub** dari PowerShell di folder proyek ini:
   ```powershell
   git remote add origin https://github.com/<username-github>/flightpulse-2015.git
   git push -u origin main
   ```
   *(Ukuran upload sangat ringan ~200 KB karena `.gitignore` mengecualikan `.venv`, `node_modules`, dan `data/`.)*
3. **Deploy ke Render.com**:
   - Daftar / masuk gratis di [dashboard.render.com](https://dashboard.render.com) menggunakan akun **GitHub** (tidak perlu kartu kredit).
   - Klik **New +** → pilih **Blueprint** (atau **Web Service** → pilih repo `flightpulse-2015`, Runtime **Docker**, Instance Type **Free**).
   - Render otomatis membaca [render.yaml](render.yaml) & [Dockerfile](Dockerfile), mem-build frontend React, mengunduh dataset 5,82 juta baris U.S. DOT 2015, dan membangun DuckDB OLAP + cache EDA (~4–6 menit).
   - Setelah status **Live**, buka URL HTTPS publik Anda: `https://flightpulse-2015.onrender.com`!

---

## Menjalankan Lokal
```powershell
.\start.ps1
```
*(Atau klik ganda `start.bat`)* lalu buka **http://127.0.0.1:8000**.
