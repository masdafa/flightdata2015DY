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
      <div className="surface-card rounded-2xl p-8 max-w-xl mx-auto text-center space-y-4">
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
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs transition cursor-pointer"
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
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Admin Data — Upload CSV (Pandas) &amp; Pusat Unduh</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Kelola unggahan CSV dengan pembersihan otomatis Pandas, unduh dataset agregasi/mentah, dan sinkronisasi OLAP.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <a
            href="/admin/"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white hover:bg-slate-50 border border-slate-300 text-xs font-semibold text-slate-700 transition"
          >
            <ExternalLink className="w-3.5 h-3.5 text-blue-600" />
            <span>Django Admin (/admin/)</span>
          </a>
          <button
            type="button"
            disabled={busy}
            onClick={handleRebuildFull}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
            <span>Pulihkan Dataset Penuh (5,82 Jt)</span>
          </button>
        </div>
      </div>

      {statusMsg && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs sm:text-sm text-emerald-800 flex items-start gap-2.5">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
          <span>{statusMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs sm:text-sm text-rose-800 flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Upload & Download Grid */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Upload CSV */}
        <div className="xl:col-span-7 surface-card rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900">1. Upload CSV &amp; Pipeline Pembersihan Pandas</h3>
            <button
              type="button"
              onClick={() => handleDownload(() => api.exportCsv('template'))}
              className="text-xs font-semibold text-blue-600 hover:text-blue-700 underline cursor-pointer"
            >
              Unduh Template CSV
            </button>
          </div>

          <form onSubmit={handleUpload} className="space-y-4">
            <label className="block rounded-xl border-2 border-dashed border-slate-300 hover:border-blue-400 bg-slate-50 p-6 text-center cursor-pointer transition">
              <UploadCloud className="w-7 h-7 text-blue-600 mx-auto mb-2" />
              <div className="text-sm font-semibold text-slate-900">
                {selectedFile ? selectedFile.name : 'Pilih file CSV penerbangan (.csv)'}
              </div>
              <div className="text-xs text-slate-500 mt-1">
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
                      ? 'bg-blue-50 border-blue-500 text-blue-950'
                      : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
                  }`}
                >
                  <div className="font-semibold">{m.label}</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">{m.desc}</div>
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-semibold text-xs transition cursor-pointer"
              >
                <UploadCloud className="w-4 h-4" />
                <span>{busy ? 'Memproses...' : 'Jalankan Pipeline Pandas'}</span>
              </button>

              <button
                type="button"
                disabled={busy}
                onClick={handleDemoClean}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 font-semibold text-xs transition cursor-pointer disabled:opacity-50"
              >
                <span>Demo Pembersihan Pandas (10.000 Baris)</span>
              </button>
            </div>
          </form>
        </div>

        {/* Download Center */}
        <div className="xl:col-span-5 surface-card rounded-2xl p-5 sm:p-6 space-y-4">
          <h3 className="text-sm font-bold text-slate-900">2. Pusat Unduh Data (CSV, PDF &amp; Parquet)</h3>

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
                className="flex items-center gap-2 px-3 py-2 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-xs font-medium text-slate-700 cursor-pointer transition"
              >
                <FileSpreadsheet className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{btn.label}</span>
              </button>
            ))}

            <button
              type="button"
              onClick={() => handleDownload(onExportPdf)}
              className="flex items-center gap-2 px-3 py-2 rounded-lg bg-blue-50 hover:bg-blue-100 border border-blue-200 text-xs font-semibold text-blue-700 cursor-pointer transition"
            >
              <FileDown className="w-4 h-4 text-blue-600 shrink-0" />
              <span>Laporan PDF</span>
            </button>
          </div>

          <div className="pt-3 border-t border-slate-100 space-y-2">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Dataset Mentah di Server (`data/raw/`)
            </div>
            <div className="space-y-1.5">
              {rawFiles.map((f) => (
                <div
                  key={f.name}
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-slate-50 border border-slate-200/80 text-xs"
                >
                  <div>
                    <span className="font-mono-num text-slate-800 font-medium">{f.name}</span>
                    <span className="text-slate-500 ml-2">({f.size_mb} MB)</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDownload(() => api.adminDownloadRaw(f.name))}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white hover:bg-slate-100 border border-slate-200 text-blue-700 font-semibold cursor-pointer transition"
                  >
                    <Download className="w-3 h-3" />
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
        <section className="surface-card rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">Laporan Pipeline Pembersihan Pandas</h3>
            <span className="text-xs font-mono-num text-emerald-700 font-semibold">
              Delay Rate Bersih: {cleaningReport.delayed_rate_pct}%
            </span>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5">
              <div className="text-xs text-slate-500">Baris Mentah</div>
              <div className="text-xl font-bold text-slate-900 font-mono-num mt-1">
                {formatNumber(cleaningReport.rows_raw)}
              </div>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5">
              <div className="text-xs text-slate-500">Duplikat Dihapus</div>
              <div className="text-xl font-bold text-amber-600 font-mono-num mt-1">
                {formatNumber(cleaningReport.duplicates_removed)}
              </div>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5">
              <div className="text-xs text-slate-500">Missing Values Ditangani</div>
              <div className="text-xl font-bold text-blue-700 font-mono-num mt-1">
                {formatNumber(cleaningReport.missing_values_handled)}
              </div>
            </div>
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3.5">
              <div className="text-xs text-emerald-800">Baris Bersih</div>
              <div className="text-xl font-bold text-emerald-700 font-mono-num mt-1">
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
                  className="text-[11px] font-mono-num px-2.5 py-1 rounded-md bg-slate-50 border border-slate-200 text-slate-700"
                >
                  <strong className="text-blue-700">{tc.column}</strong>: {tc.from} → {tc.to}
                </span>
              ))}
            </div>
          </div>

          {cleaningReport.preview?.length > 0 && (
            <div className="overflow-x-auto">
              <div className="text-xs font-semibold text-slate-700 mb-2">Preview 10 Baris Data Bersih:</div>
              <table className="w-full text-left border-collapse text-[11px] font-mono-num">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    {['MONTH', 'DAY', 'DEP_HOUR', 'AIRLINE', 'ORIGIN_AIRPORT', 'DESTINATION_AIRPORT', 'DEPARTURE_DELAY', 'ARRIVAL_DELAY', 'CANCELLED', 'IS_DELAYED_15'].map((c) => (
                      <th key={c} className="py-2 px-2">
                        {c}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {cleaningReport.preview.map((row, idx) => (
                    <tr key={idx} className="hover:bg-slate-50">
                      <td className="py-1.5 px-2">{row.MONTH}</td>
                      <td className="py-1.5 px-2">{row.DAY}</td>
                      <td className="py-1.5 px-2">{row.DEP_HOUR}</td>
                      <td className="py-1.5 px-2 text-blue-700 font-semibold">{row.AIRLINE}</td>
                      <td className="py-1.5 px-2">{row.ORIGIN_AIRPORT}</td>
                      <td className="py-1.5 px-2">{row.DESTINATION_AIRPORT}</td>
                      <td className="py-1.5 px-2">{row.DEPARTURE_DELAY ?? 'NULL'}</td>
                      <td className="py-1.5 px-2">{row.ARRIVAL_DELAY ?? 'NULL'}</td>
                      <td className="py-1.5 px-2">{row.CANCELLED}</td>
                      <td className="py-1.5 px-2">{row.IS_DELAYED_15}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* Upload Logs */}
      <section className="surface-card rounded-2xl p-5">
        <h3 className="text-sm font-bold text-slate-900 mb-3">Riwayat Upload &amp; Pembersihan Data</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-2 px-2">Waktu</th>
                <th className="py-2 px-2">File</th>
                <th className="py-2 px-2">Mode</th>
                <th className="py-2 px-2 text-right">Raw</th>
                <th className="py-2 px-2 text-right">Duplikat</th>
                <th className="py-2 px-2 text-right">Missing</th>
                <th className="py-2 px-2 text-right">Bersih</th>
                <th className="py-2 px-2">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {logs.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-6 text-center text-slate-500">
                    Belum ada riwayat upload.
                  </td>
                </tr>
              ) : (
                logs.map((l) => (
                  <tr key={l.id} className="hover:bg-slate-50">
                    <td className="py-2 px-2 text-slate-500 whitespace-nowrap">{l.created_at}</td>
                    <td className="py-2 px-2 font-medium text-slate-900">{l.filename}</td>
                    <td className="py-2 px-2">
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[11px] font-medium">
                        {l.mode}
                      </span>
                    </td>
                    <td className="py-2 px-2 text-right font-mono-num text-slate-700">{formatNumber(l.rows_raw)}</td>
                    <td className="py-2 px-2 text-right font-mono-num text-amber-600">{formatNumber(l.duplicates_removed)}</td>
                    <td className="py-2 px-2 text-right font-mono-num text-blue-700">{formatNumber(l.missing_values_handled)}</td>
                    <td className="py-2 px-2 text-right font-mono-num text-emerald-700">{formatNumber(l.rows_clean)}</td>
                    <td className="py-2 px-2">
                      <span
                        className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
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
