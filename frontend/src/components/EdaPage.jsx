import { useMemo } from 'react';
import EChart from './EChart';
import DelayDistributionChart from './DelayDistributionChart';
import { formatNumber, formatPercent } from '../api/client';

export default function EdaPage({ eda, loading }) {
  const dq = eda?.data_quality || {};
  const stats = eda?.descriptive_stats || [];
  const outliers = eda?.outliers || [];
  const corr = eda?.correlation || { labels: [], matrix: [] };

  const corrOption = useMemo(() => {
    const labels = corr.labels || [];
    const matrix = corr.matrix || [];
    const cells = [];
    for (let i = 0; i < matrix.length; i++) {
      for (let j = 0; j < matrix[i].length; j++) {
        cells.push([j, i, matrix[i][j]]);
      }
    }
    return {
      backgroundColor: 'transparent',
      tooltip: {
        position: 'top',
        backgroundColor: '#ffffff',
        borderColor: '#e2e8f0',
        borderWidth: 1,
        textStyle: { color: '#0f172a', fontSize: 12 },
        extraCssText: 'box-shadow: 0 8px 24px rgba(15,23,42,0.1); border-radius: 10px;',
        formatter: (p) => {
          const [x, y, val] = p.value;
          const strength =
            Math.abs(val) >= 0.7
              ? 'Sangat Kuat'
              : Math.abs(val) >= 0.3
                ? 'Sedang'
                : Math.abs(val) >= 0.1
                  ? 'Lemah'
                  : 'Sangat Lemah / Tidak Berkorelasi';
          return `
            <div style="font-weight:700;color:#0f172a;margin-bottom:4px">${labels[y]} ↔ ${labels[x]}</div>
            <div>Korelasi Pearson (r): <b style="color:#2563eb">${Number(val).toFixed(3)}</b></div>
            <div>Interpretasi: <b>${strength}</b></div>
          `;
        },
      },
      grid: { top: 14, left: 102, right: 20, bottom: 72 },
      xAxis: {
        type: 'category',
        data: labels,
        axisLabel: { color: '#475569', fontSize: 11, rotate: 20 },
        axisLine: { lineStyle: { color: '#e2e8f0' } },
      },
      yAxis: {
        type: 'category',
        data: labels,
        inverse: true,
        axisLabel: { color: '#334155', fontSize: 11 },
        axisLine: { lineStyle: { color: '#e2e8f0' } },
      },
      visualMap: {
        min: -1,
        max: 1,
        dimension: 2,
        calculable: false,
        orient: 'horizontal',
        left: 'center',
        bottom: 2,
        text: ['+1.0 (Positif)', '-1.0 (Negatif)'],
        textStyle: { color: '#64748b', fontSize: 10 },
        inRange: {
          color: ['#dc2626', '#fca5a5', '#f8fafc', '#93c5fd', '#2563eb'],
        },
      },
      series: [
        {
          name: 'Korelasi Pearson',
          type: 'heatmap',
          data: cells,
          label: {
            show: true,
            fontSize: 11,
            fontFamily: 'JetBrains Mono, monospace',
            formatter: (p) => Number(p.value[2]).toFixed(2),
            color: '#0f172a',
          },
          itemStyle: {
            borderColor: '#ffffff',
            borderWidth: 2,
            borderRadius: 4,
          },
        },
      ],
    };
  }, [corr]);

  return (
    <div className="space-y-6">
      {/* Clean Page Intro */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Exploratory Data Analysis (EDA)</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Statistik deskriptif, pemeriksaan missing value, deteksi outlier IQR, distribusi, dan matriks korelasi Pearson.
          </p>
        </div>
        {eda?.meta && (
          <span className="text-xs font-mono-num text-slate-500">
            Waktu scan EDA: {eda.meta.query_ms} ms
          </span>
        )}
      </div>

      {/* Calm Data Quality Metrics */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="surface-card rounded-2xl p-4 sm:p-5">
          <div className="text-xs font-medium text-slate-500">Total Baris Dianalisis</div>
          <div className="text-2xl font-bold text-slate-900 font-mono-num mt-1">
            {loading ? '...' : formatNumber(dq.total_rows)}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">Irisan aktif dari flights_fact</div>
        </div>

        <div className="surface-card rounded-2xl p-4 sm:p-5">
          <div className="text-xs font-medium text-slate-500">Missing ARRIVAL_DELAY</div>
          <div className="text-2xl font-bold text-amber-600 font-mono-num mt-1">
            {loading ? '...' : formatNumber(dq.missing_arrival_delay)}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            {dq.total_rows ? formatPercent((dq.missing_arrival_delay / dq.total_rows) * 100, 2) : '—'} (batal &amp; dialihkan)
          </div>
        </div>

        <div className="surface-card rounded-2xl p-4 sm:p-5">
          <div className="text-xs font-medium text-slate-500">Missing DEPARTURE_DELAY</div>
          <div className="text-2xl font-bold text-rose-600 font-mono-num mt-1">
            {loading ? '...' : formatNumber(dq.missing_departure_delay)}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            Batal: {formatNumber(dq.cancelled_rows)} • Dialihkan: {formatNumber(dq.diverted_rows)}
          </div>
        </div>

        <div className="surface-card rounded-2xl p-4 sm:p-5">
          <div className="text-xs font-medium text-slate-500">Kode Non-IATA (Okt 2015)</div>
          <div className="text-2xl font-bold text-slate-900 font-mono-num mt-1">
            {loading ? '...' : formatNumber(dq.non_iata_october_rows)}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">ID numerik 5-digit BTS Okt 2015</div>
        </div>
      </section>

      {/* Descriptive Statistics Table */}
      <section className="surface-card rounded-2xl p-5 sm:p-6">
        <div className="mb-4">
          <h3 className="text-sm font-bold text-slate-900">1. Statistik Deskriptif Variabel Numerik</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Ukuran pemusatan (Mean, Median) dan sebaran (Std, Q1–Q3, P95, Min–Max).
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-2.5 px-3">Variabel</th>
                <th className="py-2.5 px-2 text-right">Valid</th>
                <th className="py-2.5 px-2 text-right">Missing</th>
                <th className="py-2.5 px-2 text-right">Mean</th>
                <th className="py-2.5 px-2 text-right">Std</th>
                <th className="py-2.5 px-2 text-right">Min</th>
                <th className="py-2.5 px-2 text-right">Q1</th>
                <th className="py-2.5 px-2 text-right text-blue-700">Median</th>
                <th className="py-2.5 px-2 text-right">Q3</th>
                <th className="py-2.5 px-2 text-right">P95</th>
                <th className="py-2.5 px-2 text-right">Max</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono-num">
              {loading ? (
                <tr>
                  <td colSpan={11} className="py-8 text-center text-slate-500 font-sans">
                    Menghitung statistik deskriptif...
                  </td>
                </tr>
              ) : (
                stats.map((row) => (
                  <tr key={row.column} className="hover:bg-slate-50">
                    <td className="py-3 px-3 font-sans font-semibold text-slate-900 whitespace-nowrap">{row.label}</td>
                    <td className="py-3 px-2 text-right text-slate-600">{formatNumber(row.count)}</td>
                    <td className="py-3 px-2 text-right text-amber-600">{formatPercent(row.missing_pct, 2)}</td>
                    <td className="py-3 px-2 text-right text-slate-900 font-semibold">{row.mean}</td>
                    <td className="py-3 px-2 text-right text-slate-600">{row.std}</td>
                    <td className="py-3 px-2 text-right text-slate-500">{row.min}</td>
                    <td className="py-3 px-2 text-right text-slate-600">{row.q25}</td>
                    <td className="py-3 px-2 text-right text-blue-700 font-semibold">{row.median}</td>
                    <td className="py-3 px-2 text-right text-slate-600">{row.q75}</td>
                    <td className="py-3 px-2 text-right text-amber-600">{row.p95}</td>
                    <td className="py-3 px-2 text-right text-rose-600">{formatNumber(row.max)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Outliers + Distribution */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-6 surface-card rounded-2xl p-5 flex flex-col">
          <div className="mb-4">
            <h3 className="text-sm font-bold text-slate-900">2. Deteksi Outlier (Metode IQR: 1,5 × IQR)</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Rentang normal [Q1 − 1,5×IQR, Q3 + 1,5×IQR] serta proporsi pencilan tiap variabel.
            </p>
          </div>
          <div className="overflow-x-auto flex-1">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-2 px-2">Variabel</th>
                  <th className="py-2 px-2 text-right">IQR</th>
                  <th className="py-2 px-2 text-right">Batas Normal</th>
                  <th className="py-2 px-2 text-right">Outlier</th>
                  <th className="py-2 px-2 text-right">%</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono-num">
                {outliers.map((o) => (
                  <tr key={o.column} className="hover:bg-slate-50">
                    <td className="py-2.5 px-2 font-sans font-medium text-slate-800">{o.label}</td>
                    <td className="py-2.5 px-2 text-right text-slate-600">{o.iqr}</td>
                    <td className="py-2.5 px-2 text-right text-slate-500 whitespace-nowrap">
                      [{o.lower_fence}, {o.upper_fence}]
                    </td>
                    <td className="py-2.5 px-2 text-right text-slate-700">{formatNumber(o.outlier_count)}</td>
                    <td className="py-2.5 px-2 text-right">
                      <span
                        className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                          o.outlier_pct >= 10
                            ? 'bg-rose-50 text-rose-700'
                            : 'bg-amber-50 text-amber-700'
                        }`}
                      >
                        {formatPercent(o.outlier_pct, 2)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="xl:col-span-6">
          <DelayDistributionChart data={eda?.distribution} loading={loading} />
        </div>
      </section>

      {/* Correlation Matrix */}
      <section className="surface-card rounded-2xl p-5 sm:p-6">
        <div className="mb-3">
          <h3 className="text-sm font-bold text-slate-900">3. Matriks Korelasi Pearson (7 × 7 Variabel)</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Koefisien korelasi antara −1,0 hingga +1,0 dihitung langsung pada seluruh baris aktif.
          </p>
        </div>
        <EChart option={corrOption} loading={loading} className="w-full h-[380px]" />
      </section>
    </div>
  );
}
