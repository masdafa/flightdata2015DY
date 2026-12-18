import { useMemo } from 'react';
import EChart from './EChart';
import { formatCompact, formatNumber, formatPercent } from '../api/client';

// Palet kategorikal dengan jarak hue lebar agar tiap penyebab mudah dibedakan
const CAUSE_COLORS = {
  late_aircraft: '#2563eb', // biru
  airline: '#0d9488', // teal
  air_system: '#7c3aed', // ungu
  weather: '#f59e0b', // amber
  security: '#e11d48', // merah muda tua
};

export default function DelayCauseBreakdown({ data, loading }) {
  const causes = data?.delay_causes || [];
  const cancelReasons = data?.cancellation_reasons || [];

  const totalCauseMinutes = useMemo(
    () => causes.reduce((acc, c) => acc + (c.total_minutes || 0), 0),
    [causes],
  );

  const option = useMemo(() => {
    return {
      backgroundColor: 'transparent',
      tooltip: {
        trigger: 'item',
        confine: true,
        backgroundColor: '#ffffff',
        borderColor: '#e2e8f0',
        borderWidth: 1,
        textStyle: { color: '#0f172a', fontSize: 12 },
        extraCssText: 'box-shadow: 0 8px 24px rgba(15,23,42,0.12); border-radius: 10px;',
        formatter: (p) => `
          <div style="font-weight:700;color:#0f172a;margin-bottom:4px">${p.name}</div>
          <div>Total Menit Delay: <b>${formatNumber(p.value)} menit</b></div>
          <div>Proporsi: <b style="color:#2563eb">${p.percent}%</b></div>
        `,
      },
      series: [
        {
          name: 'Kategori Delay',
          type: 'pie',
          radius: ['52%', '80%'],
          center: ['50%', '50%'],
          avoidLabelOverlap: true,
          itemStyle: {
            borderRadius: 6,
            borderColor: '#ffffff',
            borderWidth: 2,
          },
          label: { show: false },
          emphasis: {
            scale: true,
            scaleSize: 4,
            label: {
              show: true,
              fontSize: 13,
              fontWeight: 'bold',
              color: '#0f172a',
              formatter: '{d}%',
            },
          },
          data: causes.map((c) => ({
            name: c.label,
            value: Math.round(c.total_minutes),
            itemStyle: { color: CAUSE_COLORS[c.key] || '#94a3b8' },
          })),
        },
      ],
    };
  }, [causes]);

  const totalCancelled = useMemo(
    () => cancelReasons.reduce((acc, r) => acc + (r.count || 0), 0),
    [cancelReasons],
  );

  return (
    <div className="surface-card rounded-2xl p-4 sm:p-5 lg:p-6 flex flex-col justify-between gap-4 h-full">
      <div>
        <h2 className="text-[15px] sm:text-base font-bold text-slate-900 leading-snug">
          Komposisi Kategori Delay &amp; Pembatalan
        </h2>
        <p className="text-xs sm:text-[13px] text-slate-600 mt-0.5">
          Distribusi total menit delay menurut 5 kategori resmi U.S. DOT
        </p>
      </div>

      {/* Responsive Donut + Crisp Scannable Legend */}
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
        <div className="sm:col-span-5">
          <EChart option={option} loading={loading} className="w-full h-[230px] sm:h-[260px]" />
        </div>
        <div className="sm:col-span-7 space-y-2">
          {causes.map((c) => {
            const pct = totalCauseMinutes > 0 ? (c.total_minutes / totalCauseMinutes) * 100 : 0;
            const color = CAUSE_COLORS[c.key] || '#94a3b8';
            return (
              <div key={c.key} className="flex items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: color }}
                  />
                  <span className="font-medium text-slate-700 truncate">{c.label}</span>
                </div>
                <div className="flex items-center gap-2 shrink-0 font-mono-num">
                  <span className="text-[11px] text-slate-500 hidden sm:inline">
                    {formatCompact(c.total_minutes)} mnt
                  </span>
                  <span className="font-bold text-slate-900 w-11 text-right">
                    {formatPercent(pct, 1)}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Cancellation Reasons */}
      <div className="pt-3.5 border-t border-slate-100">
        <div className="text-xs font-semibold text-slate-600 mb-2.5">
          Alasan Pembatalan ({formatCompact(totalCancelled)} penerbangan)
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {cancelReasons.map((r) => {
            const pct = totalCancelled > 0 ? (r.count / totalCancelled) * 100 : 0;
            return (
              <div
                key={r.code}
                className="rounded-xl bg-slate-50 border border-slate-200/80 px-3 py-2.5"
              >
                <div className="text-[11px] font-medium text-slate-600 truncate" title={r.label}>
                  {r.label}
                </div>
                <div className="text-sm font-bold text-slate-900 font-mono-num mt-0.5">
                  {formatPercent(pct, 1)}
                </div>
                <div className="text-[11px] text-slate-500 font-mono-num">
                  {formatNumber(r.count)}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
