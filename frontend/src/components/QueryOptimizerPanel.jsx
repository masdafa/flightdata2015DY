import { useState } from 'react';
import { Play, CheckCircle2, Database, Layers, MapPin, GitBranch } from 'lucide-react';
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

  const archCards = [
    {
      label: 'Fact Table (Sorted)',
      value: formatNumber(tables.flights_fact_rows),
      note: 'ORDER BY month, airline, origin, dep_hour',
      valueCls: 'text-slate-900',
      icon: Database,
      iconCls: 'bg-slate-100 text-slate-600',
    },
    {
      label: 'OLAP Cube Overview',
      value: formatNumber(tables.cube_overview_rows || tables.cube_main_rows),
      note: `Kompresi ${tables.compression_ratio ? `${tables.compression_ratio}×` : '—'} (100% eksak)`,
      valueCls: 'text-blue-700',
      noteCls: 'text-emerald-700 font-semibold',
      icon: Layers,
      iconCls: 'bg-blue-50 text-blue-600',
    },
    {
      label: 'OLAP Cube Bandara',
      value: formatNumber(tables.cube_main_rows),
      note: `Cube Tujuan: ${formatNumber(tables.cube_dest_rows)} baris`,
      valueCls: 'text-slate-900',
      icon: MapPin,
      iconCls: 'bg-indigo-50 text-indigo-600',
    },
    {
      label: 'OLAP Cube Rute O-D',
      value: formatNumber(tables.cube_routes_rows),
      note: 'Agregasi rute instan',
      valueCls: 'text-slate-900',
      icon: GitBranch,
      iconCls: 'bg-emerald-50 text-emerald-600',
    },
  ];

  return (
    <section className="space-y-5 sm:space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-lg sm:text-xl font-bold text-slate-900">
            Optimasi Query Backend (Django + DuckDB OLAP)
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 mt-0.5 leading-relaxed">
            Perbandingan performa agregasi pada 5,82 juta baris: Raw Parquet vs Sorted Fact Table vs Materialized OLAP Cube.
          </p>
        </div>

        <button
          type="button"
          onClick={runLiveBenchmark}
          disabled={running}
          className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-semibold text-xs sm:text-[13px] transition cursor-pointer shrink-0 shadow-2xs"
        >
          <Play className="w-3.5 h-3.5 fill-current" />
          <span>{running ? 'Menjalankan Benchmark...' : 'Jalankan Benchmark Langsung'}</span>
        </button>
      </div>

      {/* Architecture Cards */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
        {archCards.map((c) => {
          const Icon = c.icon;
          return (
            <div key={c.label} className="surface-card rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-2">
              <div className="flex items-start justify-between gap-2">
                <span className="text-xs font-semibold text-slate-600 leading-snug">{c.label}</span>
                <span className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${c.iconCls}`}>
                  <Icon className="w-4 h-4" />
                </span>
              </div>
              <div>
                <div className={`text-lg sm:text-xl font-extrabold font-mono-num break-words ${c.valueCls}`}>
                  {c.value}{' '}
                  <span className="text-xs font-normal text-slate-500">baris</span>
                </div>
                <div className={`text-[11px] sm:text-xs mt-1 leading-snug ${c.noteCls || 'text-slate-500'}`}>
                  {c.note}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {error && (
        <div className="rounded-xl bg-rose-50 border border-rose-200 p-4 text-xs sm:text-sm text-rose-800">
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
                  className={`rounded-2xl p-4 sm:p-5 border bg-white ${
                    isFastest ? 'border-emerald-300 ring-2 ring-emerald-100' : 'border-slate-200'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                    <span className="text-sm font-bold text-slate-900">{stage.label}</span>
                    {isFastest && (
                      <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700">
                        {benchmark.speedup_vs_raw}× lebih cepat
                      </span>
                    )}
                  </div>
                  <div className="text-2xl font-extrabold font-mono-num text-slate-900 my-2">
                    {stage.duration_ms}{' '}
                    <span className="text-sm font-normal text-slate-500">ms</span>
                  </div>
                  <div className="w-full h-2.5 rounded-full bg-slate-100 overflow-hidden mb-3">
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
                  <div className="text-xs text-slate-700">
                    Baris dipindai:{' '}
                    <strong className="font-mono-num text-slate-900">{formatNumber(stage.rows_scanned)}</strong>
                  </div>
                  <div className="text-xs text-slate-600 mt-1 leading-relaxed">{stage.description}</div>
                </div>
              );
            })}
          </div>

          <div className="surface-card rounded-2xl p-4 sm:p-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>Verifikasi Hasil &amp; SQL EXPLAIN Plan</span>
              </div>
              <span className="text-xs font-mono-num text-emerald-700 font-semibold">
                Exact match: {benchmark.exact_match ? 'YA (100% identik)' : 'Periksa'}
              </span>
            </div>
            <pre className="text-xs font-mono-num bg-slate-50 border border-slate-200 rounded-xl p-3.5 sm:p-4 text-slate-700 overflow-x-auto whitespace-pre-wrap leading-relaxed max-h-60">
              {benchmark.explain_plan}
            </pre>
          </div>
        </div>
      ) : (
        <div className="surface-card rounded-2xl p-5 sm:p-6 text-xs sm:text-sm text-slate-600 leading-relaxed">
          Klik tombol <strong className="text-slate-900">Jalankan Benchmark Langsung</strong> untuk mengukur waktu
          eksekusi nyata pada 5,82 juta baris dataset U.S. DOT 2015 serta melihat rencana eksekusi SQL{' '}
          <code className="font-mono-num text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded">EXPLAIN</code> dari DuckDB.
        </div>
      )}
    </section>
  );
}
