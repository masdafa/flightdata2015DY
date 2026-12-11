import { useMemo } from 'react';
import { Database, AlertCircle, AlertTriangle, Hash } from 'lucide-react';
import EChart from './EChart';
import DelayDistributionChart from './DelayDistributionChart';
import { formatNumber, formatPercent } from '../api/client';
import { useViewport } from '../hooks/useViewport';

function shortenCorrLabel(label = '') {
  const map = {
    'Departure Delay': 'Dep Delay',
    'Arrival Delay': 'Arr Delay',
    'Scheduled Time': 'Sched',
    'Elapsed Time': 'Elapsed',
    'Air Time': 'Air Time',
    'Taxi Out': 'Taxi Out',
    Distance: 'Distance',
    'Dep. Delay': 'Dep Del',
    'Arr. Delay': 'Arr Del',
  };
  if (map[label]) return map[label];
  return label.length > 10 ? `${label.slice(0, 9)}…` : label;
}

export default function EdaPage({ eda, loading }) {
  const { isMobile } = useViewport();
  const dq = eda?.data_quality || {};
  const stats = eda?.descriptive_stats || [];
  const outliers = eda?.outliers || [];
  const corr = eda?.correlation || { labels: [], matrix: [] };

  const corrOption = useMemo(() => {
    const labels = corr.labels || [];
    const displayLabels = isMobile ? labels.map(shortenCorrLabel) : labels;
    const matrix = corr.matrix || [];
    const cells = [];
    for (let i = 0; i < matrix.length; i++) {
      for (let j = 0; j < matrix[i].length; j++) {
        const val = Number(matrix[i][j] ?? 0);
        cells.push({
          value: [j, i, val],
          label: {
            color: Math.abs(val) >= 0.55 ? '#ffffff' : '#0f172a',
          },
        });
      }
    }
    return {
      backgroundColor: 'transparent',
      tooltip: {
        position: 'top',
        confine: true,
        backgroundColor: '#ffffff',
        borderColor: '#e2e8f0',
        borderWidth: 1,
        textStyle: { color: '#0f172a', fontSize: 12 },
        extraCssText: 'box-shadow: 0 8px 24px rgba(15,23,42,0.12); border-radius: 10px;',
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
      grid: {
        top: 12,
        left: isMobile ? 68 : 114,
        right: isMobile ? 10 : 20,
        bottom: isMobile ? 84 : 76,
      },
      xAxis: {
        type: 'category',
        data: displayLabels,
        axisLabel: {
          color: '#475569',
          fontSize: isMobile ? 9.5 : 11,
          rotate: isMobile ? 38 : 22,
          interval: 0,
        },
        axisLine: { lineStyle: { color: '#e2e8f0' } },
        axisTick: { show: false },
      },
      yAxis: {
        type: 'category',
        data: displayLabels,
        inverse: true,
        axisLabel: {
          color: '#1e293b',
          fontSize: isMobile ? 9.5 : 11.5,
          width: isMobile ? 60 : 104,
          overflow: 'truncate',
        },
        axisLine: { lineStyle: { color: '#e2e8f0' } },
        axisTick: { show: false },
      },
      visualMap: {
        min: -1,
        max: 1,
        dimension: 2,
        calculable: false,
        orient: 'horizontal',
        left: 'center',
        bottom: 2,
        itemWidth: isMobile ? 10 : 14,
        itemHeight: isMobile ? 96 : 140,
        text: ['+1.0 (Positif)', '-1.0 (Negatif)'],
        textStyle: { color: '#64748b', fontSize: 10.5 },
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
            fontSize: isMobile ? 9.5 : 11,
            fontWeight: 600,
            fontFamily: 'JetBrains Mono, monospace',
            formatter: (p) => Number(p.value[2]).toFixed(2),
          },
          itemStyle: {
            borderColor: '#ffffff',
            borderWidth: isMobile ? 1.5 : 2,
            borderRadius: 4,
          },
        },
      ],
    };
  }, [corr, isMobile]);

  const dqCards = [
    {
      label: 'Total Baris Dianalisis',
      value: loading ? '...' : formatNumber(dq.total_rows),
      note: 'Irisan aktif dari flights_fact',
      valueCls: 'text-slate-900',
      icon: Database,
      iconCls: 'bg-blue-50 text-blue-600',
    },
    {
      label: 'Missing ARRIVAL_DELAY',
      value: loading ? '...' : formatNumber(dq.missing_arrival_delay),
      note: `${dq.total_rows ? formatPercent((dq.missing_arrival_delay / dq.total_rows) * 100, 2) : '—'} (batal & dialihkan)`,
      valueCls: 'text-amber-600',
      icon: AlertCircle,
      iconCls: 'bg-amber-50 text-amber-600',
    },
    {
      label: 'Missing DEPARTURE_DELAY',
      value: loading ? '...' : formatNumber(dq.missing_departure_delay),
      note: `Batal: ${formatNumber(dq.cancelled_rows)} • Dialihkan: ${formatNumber(dq.diverted_rows)}`,
      valueCls: 'text-rose-600',
      icon: AlertTriangle,
      iconCls: 'bg-rose-50 text-rose-600',
    },
    {
      label: 'Kode Non-IATA (Okt 2015)',
      value: loading ? '...' : formatNumber(dq.non_iata_october_rows),
      note: 'ID numerik 5-digit BTS Okt 2015',
      valueCls: 'text-slate-900',
      icon: Hash,
      iconCls: 'bg-indigo-50 text-indigo-600',
    },
  ];

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Page Intro */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          <h2 className="text-lg sm:text-xl font-bold text-slate-900">
            Exploratory Data Analysis (EDA)
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 mt-0.5 leading-relaxed">
            Statistik deskriptif, pemeriksaan missing value, deteksi outlier IQR, distribusi, dan matriks korelasi Pearson.
          </p>
        </div>
        {eda?.meta && (
          <span className="inline-flex items-center self-start sm:self-auto px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-xs font-mono-num text-slate-600 shrink-0">
            Waktu scan EDA: {eda.meta.query_ms} ms
          </span>
        )}
      </div>

      {/* Data Quality Metrics */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {dqCards.map((c) => {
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
                <div className={`text-lg sm:text-2xl font-extrabold font-mono-num tracking-tight break-words ${c.valueCls}`}>
                  {c.value}
                </div>
                <div className="text-[11px] sm:text-xs text-slate-500 mt-1 leading-snug">{c.note}</div>
              </div>
            </div>
          );
        })}
      </section>

      {/* Descriptive Statistics */}
      <section className="surface-card rounded-2xl p-4 sm:p-5 lg:p-6">
        <div className="mb-4">
          <h3 className="text-[15px] sm:text-base font-bold text-slate-900">
            1. Statistik Deskriptif Variabel Numerik
          </h3>
          <p className="text-xs sm:text-[13px] text-slate-600 mt-0.5">
            Ukuran pemusatan (Mean, Median) dan sebaran (Std, Q1–Q3, P95, Min–Max).
          </p>
        </div>

        {/* Mobile Cards for Descriptive Stats */}
        <div className="md:hidden space-y-3">
          {loading ? (
            <div className="py-8 text-center text-sm text-slate-500">Menghitung statistik deskriptif...</div>
          ) : (
            stats.map((row) => (
              <div
                key={row.column}
                className="rounded-xl border border-slate-200 bg-slate-50/50 p-3.5 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-slate-900">{row.label}</span>
                  <span className="text-[11px] font-mono-num text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full font-semibold">
                    Missing {formatPercent(row.missing_pct, 2)}
                  </span>
                </div>
                <div className="text-[11px] text-slate-500 font-mono-num">
                  Valid: <strong className="text-slate-700">{formatNumber(row.count)}</strong> baris
                </div>
                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-200/70 text-[11px] font-mono-num">
                  <div className="bg-white rounded-lg p-2 border border-slate-100">
                    <div className="text-slate-500 font-sans">Mean</div>
                    <div className="font-bold text-slate-900 mt-0.5">{row.mean}</div>
                  </div>
                  <div className="bg-blue-50/70 rounded-lg p-2 border border-blue-100">
                    <div className="text-blue-700 font-sans font-medium">Median</div>
                    <div className="font-bold text-blue-800 mt-0.5">{row.median}</div>
                  </div>
                  <div className="bg-white rounded-lg p-2 border border-slate-100">
                    <div className="text-slate-500 font-sans">Std</div>
                    <div className="font-semibold text-slate-700 mt-0.5">{row.std}</div>
                  </div>
                  <div className="bg-white rounded-lg p-2 border border-slate-100">
                    <div className="text-slate-500 font-sans">Min / Q1</div>
                    <div className="font-semibold text-slate-700 mt-0.5">
                      {row.min} / {row.q25}
                    </div>
                  </div>
                  <div className="bg-white rounded-lg p-2 border border-slate-100">
                    <div className="text-slate-500 font-sans">Q3 / P95</div>
                    <div className="font-semibold text-amber-700 mt-0.5">
                      {row.q75} / {row.p95}
                    </div>
                  </div>
                  <div className="bg-white rounded-lg p-2 border border-slate-100">
                    <div className="text-slate-500 font-sans">Max</div>
                    <div className="font-bold text-rose-600 mt-0.5">{formatNumber(row.max)}</div>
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
                <th className="py-3 px-3 rounded-tl-xl">Variabel</th>
                <th className="py-3 px-2.5 text-right">Valid</th>
                <th className="py-3 px-2.5 text-right">Missing</th>
                <th className="py-3 px-2.5 text-right">Mean</th>
                <th className="py-3 px-2.5 text-right">Std</th>
                <th className="py-3 px-2.5 text-right">Min</th>
                <th className="py-3 px-2.5 text-right">Q1</th>
                <th className="py-3 px-2.5 text-right text-blue-700">Median</th>
                <th className="py-3 px-2.5 text-right">Q3</th>
                <th className="py-3 px-2.5 text-right">P95</th>
                <th className="py-3 px-2.5 text-right rounded-tr-xl">Max</th>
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
                    <td className="py-3 px-2.5 text-right text-slate-600">{formatNumber(row.count)}</td>
                    <td className="py-3 px-2.5 text-right text-amber-600">{formatPercent(row.missing_pct, 2)}</td>
                    <td className="py-3 px-2.5 text-right text-slate-900 font-semibold">{row.mean}</td>
                    <td className="py-3 px-2.5 text-right text-slate-600">{row.std}</td>
                    <td className="py-3 px-2.5 text-right text-slate-500">{row.min}</td>
                    <td className="py-3 px-2.5 text-right text-slate-600">{row.q25}</td>
                    <td className="py-3 px-2.5 text-right text-blue-700 font-bold">{row.median}</td>
                    <td className="py-3 px-2.5 text-right text-slate-600">{row.q75}</td>
                    <td className="py-3 px-2.5 text-right text-amber-600">{row.p95}</td>
                    <td className="py-3 px-2.5 text-right text-rose-600 font-medium">{formatNumber(row.max)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Outliers + Distribution */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-5 sm:gap-6">
        <div className="xl:col-span-6 surface-card rounded-2xl p-4 sm:p-5 lg:p-6 flex flex-col">
          <div className="mb-4">
            <h3 className="text-[15px] sm:text-base font-bold text-slate-900">
              2. Deteksi Outlier (Metode IQR: 1,5 × IQR)
            </h3>
            <p className="text-xs sm:text-[13px] text-slate-600 mt-0.5">
              Rentang normal [Q1 − 1,5×IQR, Q3 + 1,5×IQR] serta proporsi pencilan tiap variabel.
            </p>
          </div>

          {/* Mobile Outlier Cards */}
          <div className="sm:hidden space-y-2.5">
            {outliers.map((o) => (
              <div
                key={o.column}
                className="rounded-xl border border-slate-200 bg-slate-50/50 p-3.5 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-slate-900">{o.label}</span>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-xs font-mono-num font-bold ${
                      o.outlier_pct >= 10
                        ? 'bg-rose-50 text-rose-700 border border-rose-200'
                        : 'bg-amber-50 text-amber-700 border border-amber-200'
                    }`}
                  >
                    {formatPercent(o.outlier_pct, 2)}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2 pt-1.5 border-t border-slate-200/70 text-[11px] font-mono-num">
                  <div>
                    <div className="text-slate-500 font-sans">IQR</div>
                    <div className="font-semibold text-slate-800 mt-0.5">{o.iqr}</div>
                  </div>
                  <div>
                    <div className="text-slate-500 font-sans">Batas Normal</div>
                    <div className="font-semibold text-slate-700 mt-0.5">
                      [{o.lower_fence}, {o.upper_fence}]
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-slate-500 font-sans">Jumlah</div>
                    <div className="font-semibold text-slate-800 mt-0.5">{formatNumber(o.outlier_count)}</div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Desktop Outlier Table */}
          <div className="hidden sm:block overflow-x-auto flex-1">
            <table className="w-full text-left border-collapse text-[13px]">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="py-2.5 px-3 rounded-tl-xl">Variabel</th>
                  <th className="py-2.5 px-2.5 text-right">IQR</th>
                  <th className="py-2.5 px-2.5 text-right">Batas Normal</th>
                  <th className="py-2.5 px-2.5 text-right">Outlier</th>
                  <th className="py-2.5 px-3 text-right rounded-tr-xl">%</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono-num">
                {outliers.map((o) => (
                  <tr key={o.column} className="hover:bg-slate-50">
                    <td className="py-3 px-3 font-sans font-semibold text-slate-800">{o.label}</td>
                    <td className="py-3 px-2.5 text-right text-slate-600">{o.iqr}</td>
                    <td className="py-3 px-2.5 text-right text-slate-600 whitespace-nowrap">
                      [{o.lower_fence}, {o.upper_fence}]
                    </td>
                    <td className="py-3 px-2.5 text-right text-slate-700">{formatNumber(o.outlier_count)}</td>
                    <td className="py-3 px-3 text-right">
                      <span
                        className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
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
      <section className="surface-card rounded-2xl p-4 sm:p-5 lg:p-6">
        <div className="mb-3">
          <h3 className="text-[15px] sm:text-base font-bold text-slate-900">
            3. Matriks Korelasi Pearson (7 × 7 Variabel)
          </h3>
          <p className="text-xs sm:text-[13px] text-slate-600 mt-0.5">
            Koefisien korelasi antara −1,0 hingga +1,0 dihitung langsung pada seluruh baris aktif. Tap sel untuk detail.
          </p>
        </div>
        <EChart option={corrOption} loading={loading} className="w-full h-[340px] sm:h-[390px]" />
      </section>
    </div>
  );
}
