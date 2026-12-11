import { useCallback, useEffect, useState } from 'react';
import {
  ShieldCheck,
  UploadCloud,
  Download,
  RefreshCw,
  FileSpreadsheet,
  FileDown,
  ExternalLink,
  CheckCircle2,
  AlertTriangle,
  Lock,
} from 'lucide-react';
import { api, formatNumber } from '../api/client';

export default function AdminDataPage({ user, onDataChanged, onExportPdf, onSwitchToAdminLogin }) {
  const [selectedFile, setSelectedFile] = useState(null);
  const [uploadMode, setUploadMode] = useState('preview');
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState(null);
  const [errorMsg, setErrorMsg] = useState(null);
  const [cleaningReport, setCleaningReport] = useState(null);
  const [logs, setLogs] = useState([]);
  const [rawFiles, setRawFiles] = useState([]);

  const loadLogs = useCallback(async () => {
    if (!user?.is_admin) return;
    try {
      const res = await api.adminGetLogs();
      setLogs(res.logs || []);
      setRawFiles(res.raw_files || []);
    } catch {
      // ignore
    }
  }, [user]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  if (!user?.is_admin) {
    return (
      <div className="surface-card rounded-2xl p-6 sm:p-8 max-w-xl mx-auto text-center space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-600 flex items-center justify-center mx-auto">
          <Lock className="w-6 h-6" />
        </div>
        <h2 className="text-lg font-bold text-slate-900">Halaman Khusus Administrator Data</h2>
        <p className="text-sm text-slate-600 leading-relaxed">
          Anda masuk sebagai <strong>{user?.full_name} (Mahasiswa)</strong>. Untuk mengunggah CSV dengan pipeline
          pembersihan Pandas atau mengunduh file dataset mentah, silakan login menggunakan akun{' '}
          <strong className="text-blue-700">Admin (admin / admin123)</strong>.
        </p>
        <button
          type="button"
          onClick={onSwitchToAdminLogin}
          className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs sm:text-[13px] transition cursor-pointer"
        >
          <ShieldCheck className="w-4 h-4" />
          <span>Keluar &amp; Masuk sebagai Admin</span>
        </button>
      </div>
    );
  }

  const handleUpload = async (e) => {
    e.preventDefault();
    if (!selectedFile) {
      setErrorMsg('Pilih file CSV terlebih dahulu.');
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await api.adminUploadCsv(selectedFile, uploadMode);
      setCleaningReport(res.cleaning_report);
      setStatusMsg(
        uploadMode === 'preview'
          ? `Pipeline Pandas selesai memvalidasi "${res.filename}" (${formatNumber(res.cleaning_report.rows_clean)} baris bersih).`
          : `Berhasil mengimpor "${res.filename}" ke DuckDB (${uploadMode}) dan membangun ulang OLAP cube.`,
      );
      await loadLogs();
      if (uploadMode !== 'preview' && onDataChanged) onDataChanged();
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleDemoClean = async () => {
    setBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await api.adminDemoClean(10000);
      setCleaningReport(res.cleaning_report);
      setStatusMsg(
        `Demo pipeline Pandas selesai pada ${formatNumber(res.cleaning_report.rows_raw)} baris sampel (${res.cleaning_report.duplicates_removed} duplikat dihapus, ${formatNumber(res.cleaning_report.missing_values_handled)} missing value ditangani).`,
      );
      await loadLogs();
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleRebuildFull = async () => {
    setBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await api.adminRebuildOlap();
      setStatusMsg(
        `Dataset penuh U.S. DOT 2015 (${formatNumber(res.summary.flights_fact_rows)} baris) dipulihkan dalam ${res.summary.elapsed_sec} detik.`,
      );
      await loadLogs();
      if (onDataChanged) onDataChanged();
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleDownload = async (fn) => {
    setErrorMsg(null);
    try {
      await fn();
    } catch (err) {
      setErrorMsg(err.message);
    }
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h2 className="text-lg sm:text-xl font-bold text-slate-900">
            Admin Data — Upload CSV (Pandas) &amp; Pusat Unduh
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 mt-0.5 leading-relaxed">
            Kelola unggahan CSV dengan pembersihan otomatis Pandas, unduh dataset agregasi/mentah, dan sinkronisasi OLAP.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-center gap-2 shrink-0">
          <a
            href="/admin/"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 sm:py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-300 text-xs font-semibold text-slate-700 transition"
          >
            <ExternalLink className="w-3.5 h-3.5 text-blue-600 shrink-0" />
            <span>Django Admin (/admin/)</span>
          </a>
          <button
            type="button"
            disabled={busy}
            onClick={handleRebuildFull}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 sm:py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${busy ? 'animate-spin' : ''}`} />
            <span>Pulihkan Dataset Penuh (5,82 Jt)</span>
          </button>
        </div>
      </div>

      {statusMsg && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs sm:text-sm text-emerald-900 flex items-start gap-2.5 leading-relaxed">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
          <span>{statusMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs sm:text-sm text-rose-900 flex items-start gap-2.5 leading-relaxed">
          <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Upload & Download Grid */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-5 sm:gap-6">
        {/* Upload CSV */}
        <div className="xl:col-span-7 surface-card rounded-2xl p-4 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-[15px] sm:text-base font-bold text-slate-900">
              1. Upload CSV &amp; Pipeline Pandas
            </h3>
            <button
              type="button"
              onClick={() => handleDownload(() => api.exportCsv('template'))}
              className="text-xs font-semibold text-blue-600 hover:text-blue-700 underline cursor-pointer"
            >
              Unduh Template CSV
            </button>
          </div>

          <form onSubmit={handleUpload} className="space-y-4">
            <label className="block rounded-2xl border-2 border-dashed border-slate-300 hover:border-blue-400 bg-slate-50/70 p-5 sm:p-6 text-center cursor-pointer transition">
              <UploadCloud className="w-8 h-8 text-blue-600 mx-auto mb-2" />
              <div className="text-sm font-bold text-slate-900 break-all">
                {selectedFile ? selectedFile.name : 'Pilih file CSV penerbangan (.csv)'}
              </div>
              <div className="text-xs text-slate-600 mt-1 leading-relaxed">
                {selectedFile
                  ? `Ukuran: ${(selectedFile.size / 1024).toFixed(1)} KB • Siap dibersihkan Pandas`
                  : 'Format kolom Kaggle 2015 Flight Delays (AIRLINE, ORIGIN_AIRPORT, DESTINATION_AIRPORT, MONTH, ARRIVAL_DELAY, dll.)'}
              </div>
              <input
                type="file"
                accept=".csv,text/csv"
                className="hidden"
                onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
              />
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
              {[
                { id: 'preview', label: 'Preview Saja', desc: 'Cek hasil Pandas tanpa ubah DB' },
                { id: 'append', label: 'Tambah (Append)', desc: 'Gabungkan ke dataset aktif' },
                { id: 'replace', label: 'Ganti (Replace)', desc: 'Ganti isi dashboard dgn CSV' },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setUploadMode(m.id)}
                  className={`rounded-xl p-3 text-left border transition cursor-pointer ${
                    uploadMode === m.id
                      ? 'bg-blue-50 border-blue-500 ring-1 ring-blue-500/20 text-blue-950'
                      : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
                  }`}
                >
                  <div className="font-bold">{m.label}</div>
                  <div className="text-[11px] text-slate-500 mt-0.5 leading-snug">{m.desc}</div>
                </button>
              ))}
            </div>

            <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5">
              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-semibold text-xs sm:text-[13px] transition cursor-pointer shadow-2xs"
              >
                <UploadCloud className="w-4 h-4 shrink-0" />
                <span>{busy ? 'Memproses...' : 'Jalankan Pipeline Pandas'}</span>
              </button>

              <button
                type="button"
                disabled={busy}
                onClick={handleDemoClean}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 font-semibold text-xs sm:text-[13px] transition cursor-pointer disabled:opacity-50"
              >
                <span>Demo Pembersihan Pandas (10.000 Baris)</span>
              </button>
            </div>
          </form>
        </div>

        {/* Download Center */}
        <div className="xl:col-span-5 surface-card rounded-2xl p-4 sm:p-6 space-y-4">
          <h3 className="text-[15px] sm:text-base font-bold text-slate-900">
            2. Pusat Unduh Data (CSV, PDF &amp; Parquet)
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {[
              { label: 'CSV Maskapai', fn: () => api.exportCsv('airlines') },
              { label: 'CSV Bandara', fn: () => api.exportCsv('airports') },
              { label: 'CSV Risiko Jam', fn: () => api.exportCsv('hourly') },
              { label: 'CSV Top 200 Rute', fn: () => api.exportCsv('routes') },
              { label: 'CSV Sampel 10rb', fn: () => api.exportCsv('sample_flights', {}, 10000) },
            ].map((btn) => (
              <button
                key={btn.label}
                type="button"
                onClick={() => handleDownload(btn.fn)}
                className="flex items-center gap-2 px-3 py-2.5 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-700 cursor-pointer transition"
              >
                <FileSpreadsheet className="w-4 h-4 text-emerald-600 shrink-0" />
                <span className="truncate">{btn.label}</span>
              </button>
            ))}

            <button
              type="button"
              onClick={() => handleDownload(onExportPdf)}
              className="flex items-center gap-2 px-3 py-2.5 rounded-xl bg-blue-50 hover:bg-blue-100 border border-blue-200 text-xs font-semibold text-blue-700 cursor-pointer transition"
            >
              <FileDown className="w-4 h-4 text-blue-600 shrink-0" />
              <span className="truncate">Laporan PDF</span>
            </button>
          </div>

          <div className="pt-3 border-t border-slate-100 space-y-2.5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Dataset Mentah di Server (`data/raw/`)
            </div>
            <div className="space-y-2">
              {rawFiles.map((f) => (
                <div
                  key={f.name}
                  className="flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200/80 text-xs"
                >
                  <div className="min-w-0 flex-1">
                    <div className="font-mono-num text-slate-800 font-semibold truncate">{f.name}</div>
                    <div className="text-[11px] text-slate-500">{f.size_mb} MB</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDownload(() => api.adminDownloadRaw(f.name))}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-blue-700 font-semibold cursor-pointer transition shrink-0"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Unduh</span>
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Pandas Cleaning Report */}
      {cleaningReport && (
        <section className="surface-card rounded-2xl p-4 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-[15px] sm:text-base font-bold text-slate-900">
              Laporan Pipeline Pembersihan Pandas
            </h3>
            <span className="px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-xs font-mono-num text-emerald-700 font-bold">
              Delay Rate Bersih: {cleaningReport.delayed_rate_pct}%
            </span>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5">
              <div className="text-xs font-medium text-slate-600">Baris Mentah</div>
              <div className="text-lg sm:text-xl font-extrabold text-slate-900 font-mono-num mt-1">
                {formatNumber(cleaningReport.rows_raw)}
              </div>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5">
              <div className="text-xs font-medium text-slate-600">Duplikat Dihapus</div>
              <div className="text-lg sm:text-xl font-extrabold text-amber-600 font-mono-num mt-1">
                {formatNumber(cleaningReport.duplicates_removed)}
              </div>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5">
              <div className="text-xs font-medium text-slate-600">Missing Ditangani</div>
              <div className="text-lg sm:text-xl font-extrabold text-blue-700 font-mono-num mt-1">
                {formatNumber(cleaningReport.missing_values_handled)}
              </div>
            </div>
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3.5">
              <div className="text-xs font-medium text-emerald-800">Baris Bersih</div>
              <div className="text-lg sm:text-xl font-extrabold text-emerald-700 font-mono-num mt-1">
                {formatNumber(cleaningReport.rows_clean)}
              </div>
            </div>
          </div>

          <div>
            <div className="text-xs font-semibold text-slate-700 mb-2">Konversi Tipe Data (Pandas):</div>
            <div className="flex flex-wrap gap-1.5">
              {(cleaningReport.type_conversions || []).map((tc) => (
                <span
                  key={tc.column}
                  className="text-[11px] font-mono-num px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 text-slate-700"
                >
                  <strong className="text-blue-700">{tc.column}</strong>: {tc.from} → {tc.to}
                </span>
              ))}
            </div>
          </div>

          {cleaningReport.preview?.length > 0 && (
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-slate-700">Preview 10 Baris Data Bersih:</span>
                <span className="text-[11px] text-slate-400 md:hidden">Geser tabel ke samping →</span>
              </div>
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-left border-collapse text-xs font-mono-num">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                      {['MONTH', 'DAY', 'DEP_HOUR', 'AIRLINE', 'ORIGIN', 'DEST', 'DEP_DELAY', 'ARR_DELAY', 'CANCELLED', 'DELAY_15'].map((c) => (
                        <th key={c} className="py-2.5 px-2.5 whitespace-nowrap">
                          {c}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-slate-700 bg-white">
                    {cleaningReport.preview.map((row, idx) => (
                      <tr key={idx} className="hover:bg-slate-50">
                        <td className="py-2 px-2.5">{row.MONTH}</td>
                        <td className="py-2 px-2.5">{row.DAY}</td>
                        <td className="py-2 px-2.5">{row.DEP_HOUR}</td>
                        <td className="py-2 px-2.5 text-blue-700 font-bold">{row.AIRLINE}</td>
                        <td className="py-2 px-2.5">{row.ORIGIN_AIRPORT}</td>
                        <td className="py-2 px-2.5">{row.DESTINATION_AIRPORT}</td>
                        <td className="py-2 px-2.5">{row.DEPARTURE_DELAY ?? 'NULL'}</td>
                        <td className="py-2 px-2.5">{row.ARRIVAL_DELAY ?? 'NULL'}</td>
                        <td className="py-2 px-2.5">{row.CANCELLED}</td>
                        <td className="py-2 px-2.5">{row.IS_DELAYED_15}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Upload Logs */}
      <section className="surface-card rounded-2xl p-4 sm:p-6">
        <h3 className="text-[15px] sm:text-base font-bold text-slate-900 mb-3.5">
          Riwayat Upload &amp; Pembersihan Data
        </h3>

        {/* Mobile Cards */}
        <div className="md:hidden space-y-2.5">
          {logs.length === 0 ? (
            <div className="py-6 text-center text-sm text-slate-500">Belum ada riwayat upload.</div>
          ) : (
            logs.map((l) => (
              <div key={l.id} className="rounded-xl border border-slate-200 bg-slate-50/50 p-3.5 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-slate-900 break-all">{l.filename}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">{l.created_at}</div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="px-2 py-0.5 rounded-md bg-slate-200/70 text-slate-700 text-[11px] font-semibold">
                      {l.mode}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${
                        l.status === 'success' ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
                      }`}
                    >
                      {l.status}
                    </span>
                  </div>
                </div>
                <div className="grid grid-cols-4 gap-2 pt-2 border-t border-slate-200/70 text-[11px] font-mono-num">
                  <div>
                    <div className="text-slate-500 font-sans">Raw</div>
                    <div className="font-semibold text-slate-800">{formatNumber(l.rows_raw)}</div>
                  </div>
                  <div>
                    <div className="text-slate-500 font-sans">Duplikat</div>
                    <div className="font-semibold text-amber-600">{formatNumber(l.duplicates_removed)}</div>
                  </div>
                  <div>
                    <div className="text-slate-500 font-sans">Missing</div>
                    <div className="font-semibold text-blue-700">{formatNumber(l.missing_values_handled)}</div>
                  </div>
                  <div className="text-right">
                    <div className="text-slate-500 font-sans">Bersih</div>
                    <div className="font-bold text-emerald-700">{formatNumber(l.rows_clean)}</div>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Desktop Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse text-[13px]">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <th className="py-2.5 px-3 rounded-tl-xl">Waktu</th>
                <th className="py-2.5 px-3">File</th>
                <th className="py-2.5 px-2.5">Mode</th>
                <th className="py-2.5 px-2.5 text-right">Raw</th>
                <th className="py-2.5 px-2.5 text-right">Duplikat</th>
                <th className="py-2.5 px-2.5 text-right">Missing</th>
                <th className="py-2.5 px-2.5 text-right">Bersih</th>
                <th className="py-2.5 px-3 rounded-tr-xl">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {logs.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-500">
                    Belum ada riwayat upload.
                  </td>
                </tr>
              ) : (
                logs.map((l) => (
                  <tr key={l.id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-3 text-slate-500 whitespace-nowrap">{l.created_at}</td>
                    <td className="py-2.5 px-3 font-semibold text-slate-900">{l.filename}</td>
                    <td className="py-2.5 px-2.5">
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-xs font-medium">
                        {l.mode}
                      </span>
                    </td>
                    <td className="py-2.5 px-2.5 text-right font-mono-num text-slate-700">{formatNumber(l.rows_raw)}</td>
                    <td className="py-2.5 px-2.5 text-right font-mono-num text-amber-600">{formatNumber(l.duplicates_removed)}</td>
                    <td className="py-2.5 px-2.5 text-right font-mono-num text-blue-700">{formatNumber(l.missing_values_handled)}</td>
                    <td className="py-2.5 px-2.5 text-right font-mono-num text-emerald-700 font-semibold">{formatNumber(l.rows_clean)}</td>
                    <td className="py-2.5 px-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                          l.status === 'success' ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
                        }`}
                      >
                        {l.status}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
