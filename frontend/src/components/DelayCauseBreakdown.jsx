import { useMemo } from 'react';
import EChart from './EChart';
import { formatCompact, formatNumber, formatPercent } from '../api/client';

const CAUSE_COLORS = {
  late_aircraft: '#2563eb',
  airline: '#0ea5e9',
  air_system: '#6366f1',
  weather: '#f59e0b',
  security: '#e11d48',
};

export default function DelayCauseBreakdown({ data, loading }) {
  const causes = data?.delay_causes || [];
  const cancelReasons = data?.cancellation_reasons || [];

  const option = useMemo(() => {
    return {
      backgroundColor: 'transparent',
      tooltip: {
        trigger: 'item',
        backgroundColor: '#ffffff',
        borderColor: '#e2e8f0',
        borderWidth: 1,
        textStyle: { color: '#0f172a', fontSize: 12 },
        extraCssText: 'box-shadow: 0 8px 24px rgba(15,23,42,0.1); border-radius: 10px;',
        formatter: (p) => `
          <div style="font-weight:700;color:#0f172a;margin-bottom:4px">${p.name}</div>
          <div>Total Menit Delay: <b>${formatNumber(p.value)} menit</b></div>
          <div>Proporsi: <b style="color:#2563eb">${p.percent}%</b></div>
        `,
      },
      legend: {
        orient: 'vertical',
        right: 4,
        top: 'middle',
        textStyle: { color: '#475569', fontSize: 11 },
      },
      series: [
        {
          name: 'Kategori Delay',
          type: 'pie',
          radius: ['48%', '76%'],
          center: ['31%', '50%'],
          avoidLabelOverlap: true,
          itemStyle: {
            borderRadius: 6,
            borderColor: '#ffffff',
            borderWidth: 2,
          },
          label: { show: false },
          emphasis: {
            label: {
              show: true,
              fontSize: 12,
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
    <div className="surface-card rounded-2xl p-5 flex flex-col justify-between h-full">
      <div>
        <h2 className="text-sm font-bold text-slate-900">Komposisi Kategori Delay &amp; Alasan Pembatalan</h2>
        <p className="text-xs text-slate-500 mt-0.5">
          Distribusi total menit keterlambatan menurut 5 kategori resmi U.S. DOT
        </p>
      </div>

      <EChart option={option} loading={loading} className="w-full h-[215px]" />

      <div className="pt-3 border-t border-slate-100">
        <div className="text-[11px] font-semibold text-slate-500 mb-2">
          Alasan Pembatalan ({formatCompact(totalCancelled)} penerbangan dibatalkan)
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {cancelReasons.map((r) => {
            const pct = totalCancelled > 0 ? (r.count / totalCancelled) * 100 : 0;
            return (
              <div key={r.code} className="rounded-xl bg-slate-50 border border-slate-200/80 px-3 py-2">
                <div className="text-[11px] text-slate-500 truncate">{r.label}</div>
                <div className="text-sm font-bold text-slate-900 font-mono-num mt-0.5">
                  {formatPercent(pct, 1)}
                </div>
                <div className="text-[10px] text-slate-500 font-mono-num">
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
