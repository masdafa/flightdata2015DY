import { useState } from 'react';
import { Play, CheckCircle2 } from 'lucide-react';
import { api, formatNumber } from '../api/client';

export default function QueryOptimizerPanel({ meta, filters }) {
  const [benchmark, setBenchmark] = useState(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState(null);

  const runLiveBenchmark = async () => {
    setRunning(true);
    setError(null);
    try {
      const res = await api.getQueryBenchmark({
        month: filters.month,
        airline: filters.airline,
        origin: filters.origin,
      });
      setBenchmark(res);
    } catch (err) {
      setError(err.message);
    } finally {
      setRunning(false);
    }
  };

  const tables = meta?.tables || {};

  return (
    <section className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Optimasi Query Backend (Django + DuckDB OLAP)</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Perbandingan performa agregasi pada 5,82 juta baris: Raw Parquet vs Sorted Fact Table vs Materialized OLAP Cube.
          </p>
        </div>

        <button
          type="button"
          onClick={runLiveBenchmark}
          disabled={running}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-semibold text-xs transition cursor-pointer shrink-0"
        >
          <Play className="w-3.5 h-3.5 fill-current" />
          {running ? 'Menjalankan Benchmark...' : 'Jalankan Benchmark Langsung'}
        </button>
      </div>

      {/* Architecture Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="surface-card rounded-2xl p-4 sm:p-5">
          <div className="text-xs font-medium text-slate-500">Fact Table (Sorted Columnar)</div>
          <div className="text-xl font-bold text-slate-900 font-mono-num mt-1">
            {formatNumber(tables.flights_fact_rows)} <span className="text-xs font-normal text-slate-500">baris</span>
          </div>
          <div className="text-[11px] text-slate-500 mt-1">ORDER BY month, airline, origin, dep_hour</div>
        </div>

        <div className="surface-card rounded-2xl p-4 sm:p-5">
          <div className="text-xs font-medium text-slate-500">OLAP Cube Overview</div>
          <div className="text-xl font-bold text-blue-700 font-mono-num mt-1">
            {formatNumber(tables.cube_overview_rows || tables.cube_main_rows)}{' '}
            <span className="text-xs font-normal text-slate-500">baris</span>
          </div>
          <div className="text-[11px] text-emerald-600 font-medium mt-1">
            Kompresi {tables.compression_ratio ? `${tables.compression_ratio}×` : '—'} (100% eksak)
          </div>
        </div>

        <div className="surface-card rounded-2xl p-4 sm:p-5">
          <div className="text-xs font-medium text-slate-500">OLAP Cube Bandara</div>
          <div className="text-xl font-bold text-slate-900 font-mono-num mt-1">
            {formatNumber(tables.cube_main_rows)} <span className="text-xs font-normal text-slate-500">baris</span>
          </div>
          <div className="text-[11px] text-slate-500 mt-1">Cube Tujuan: {formatNumber(tables.cube_dest_rows)} baris</div>
        </div>

        <div className="surface-card rounded-2xl p-4 sm:p-5">
          <div className="text-xs font-medium text-slate-500">OLAP Cube Rute O-D</div>
          <div className="text-xl font-bold text-slate-900 font-mono-num mt-1">
            {formatNumber(tables.cube_routes_rows)} <span className="text-xs font-normal text-slate-500">baris</span>
          </div>
          <div className="text-[11px] text-slate-500 mt-1">Agregasi rute instan</div>
        </div>
      </div>

      {error && (
        <div className="rounded-xl bg-rose-50 border border-rose-200 p-3.5 text-xs text-rose-700">
          Gagal menjalankan benchmark: {error}
        </div>
      )}

      {benchmark ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {benchmark.stages.map((stage) => {
              const maxMs = Math.max(...benchmark.stages.map((s) => s.duration_ms), 1);
              const pct = Math.max(4, Math.min(100, (stage.duration_ms / maxMs) * 100));
              const isFastest = stage.id === 'olap_cube';
              return (
                <div
                  key={stage.id}
                  className={`rounded-2xl p-5 border bg-white ${
                    isFastest ? 'border-emerald-300 ring-1 ring-emerald-100' : 'border-slate-200'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="text-xs font-bold text-slate-900">{stage.label}</span>
                    {isFastest && (
                      <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700">
                        {benchmark.speedup_vs_raw}× lebih cepat
                      </span>
                    )}
                  </div>
                  <div className="text-2xl font-extrabold font-mono-num text-slate-900 my-2">
                    {stage.duration_ms} <span className="text-sm font-normal text-slate-500">ms</span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden mb-2.5">
                    <div
                      className={`h-full rounded-full ${
                        stage.id === 'raw_parquet'
                          ? 'bg-rose-500'
                          : stage.id === 'sorted_fact'
                            ? 'bg-amber-500'
                            : 'bg-emerald-500'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <div className="text-xs text-slate-600">
                    Baris dipindai: <strong className="font-mono-num">{formatNumber(stage.rows_scanned)}</strong>
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1 leading-relaxed">{stage.description}</div>
                </div>
              );
            })}
          </div>

          <div className="surface-card rounded-2xl p-5">
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                <span>Verifikasi Hasil &amp; SQL EXPLAIN Plan</span>
              </div>
              <span className="text-xs font-mono-num text-emerald-700 font-semibold">
                Exact match: {benchmark.exact_match ? 'YA (100% identik)' : 'Periksa'}
              </span>
            </div>
            <pre className="text-[11px] font-mono-num bg-slate-50 border border-slate-200 rounded-xl p-4 text-slate-700 overflow-x-auto whitespace-pre-wrap leading-relaxed max-h-52">
              {benchmark.explain_plan}
            </pre>
          </div>
        </div>
      ) : (
        <div className="surface-card rounded-2xl p-6 text-xs text-slate-600 leading-relaxed">
          Klik tombol <strong className="text-slate-900">Jalankan Benchmark Langsung</strong> untuk mengukur waktu
          eksekusi nyata pada 5,82 juta baris dataset U.S. DOT 2015 serta melihat rencana eksekusi SQL{' '}
          <code className="font-mono-num text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded">EXPLAIN</code> dari DuckDB.
        </div>
      )}
    </section>
  );
}
