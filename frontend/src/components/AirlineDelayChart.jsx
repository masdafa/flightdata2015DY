import { useMemo, useState } from 'react';
import EChart from './EChart';
import { formatMinutes, formatNumber, formatPercent } from '../api/client';
import { useViewport } from '../hooks/useViewport';

const METRICS = [
  { id: 'delay_rate_pct', label: 'Delay (%)', unit: '%', color: '#2563eb' },
  { id: 'avg_arrival_delay', label: 'Rata-rata', unit: ' mnt', color: '#0284c7' },
  { id: 'cancel_rate_pct', label: 'Batal (%)', unit: '%', color: '#e11d48' },
  { id: 'delayed_flights', label: 'Jml Delay', unit: '', color: '#4f46e5' },
];

export default function AirlineDelayChart({ data, loading, selectedAirline, onSelectAirline }) {
  const { isMobile } = useViewport();
  const [metric, setMetric] = useState('delay_rate_pct');

  const rows = useMemo(() => {
    const list = [...(data?.items || [])];
    list.sort((a, b) => (b[metric] ?? 0) - (a[metric] ?? 0));
    return list;
  }, [data, metric]);

  const activeMetric = METRICS.find((m) => m.id === metric) || METRICS[0];

  const option = useMemo(() => {
    const ordered = [...rows].reverse();
    return {
      backgroundColor: 'transparent',
      tooltip: {
        trigger: 'axis',
        confine: true,
        axisPointer: { type: 'shadow' },
        backgroundColor: '#ffffff',
        borderColor: '#e2e8f0',
        borderWidth: 1,
        textStyle: { color: '#0f172a', fontSize: 12 },
        extraCssText: 'box-shadow: 0 8px 24px rgba(15,23,42,0.12); border-radius: 10px;',
        formatter: (params) => {
          const item = params?.[0];
          if (!item) return '';
          const row = ordered[item.dataIndex];
          return `
            <div style="font-weight:700;margin-bottom:6px;color:#0f172a">${row.airline_name} (${row.airline_code})</div>
            <div>Total Penerbangan: <b>${formatNumber(row.total_flights)}</b></div>
            <div>Terlambat ≥15 mnt: <b style="color:#d97706">${formatPercent(row.delay_rate_pct, 2)}</b> (${formatNumber(row.delayed_flights)})</div>
            <div>Rata-rata Arrival Delay: <b style="color:#2563eb">${formatMinutes(row.avg_arrival_delay, 2)}</b></div>
            <div>Dibatalkan: <b style="color:#e11d48">${formatPercent(row.cancel_rate_pct, 2)}</b></div>
            <div style="margin-top:6px;font-size:11px;color:#64748b">Tap/klik batang untuk filter maskapai</div>
          `;
        },
      },
      grid: {
        top: 16,
        left: isMobile ? 96 : 150,
        right: isMobile ? 52 : 62,
        bottom: 32,
      },
      xAxis: {
        type: 'value',
        axisLabel: {
          color: '#64748b',
          fontSize: isMobile ? 10 : 11,
          formatter: (val) =>
            metric === 'delayed_flights' ? `${(val / 1000).toFixed(0)}rb` : `${val}${activeMetric.unit}`,
        },
        splitLine: { lineStyle: { color: '#f1f5f9' } },
      },
      yAxis: {
        type: 'category',
        data: ordered.map((r) => {
          const cleanName = r.airline_name.replace(/ Airlines?| Inc\.?| Co\.?| Airways/gi, '').trim();
          return `${r.airline_code} · ${cleanName}`;
        }),
        axisLabel: {
          color: '#1e293b',
          fontSize: isMobile ? 10.5 : 12,
          width: isMobile ? 86 : 140,
          overflow: 'truncate',
        },
        axisLine: { lineStyle: { color: '#e2e8f0' } },
        axisTick: { show: false },
      },
      series: [
        {
          type: 'bar',
          barMaxWidth: 22,
          data: ordered.map((r, idx) => {
            const isSelected = selectedAirline && selectedAirline === r.airline_code;
            const isTop3 = idx >= ordered.length - 3;
            return {
              value: Number((r[metric] ?? 0).toFixed(2)),
              itemStyle: {
                borderRadius: [0, 6, 6, 0],
                color: isSelected
                  ? '#1d4ed8'
                  : isTop3
                    ? '#ea580c'
                    : activeMetric.color,
                opacity: selectedAirline && !isSelected ? 0.35 : 0.92,
              },
            };
          }),
          label: {
            show: true,
            position: 'right',
            color: '#334155',
            fontSize: isMobile ? 10 : 11,
            fontFamily: 'JetBrains Mono, monospace',
            formatter: (p) =>
              metric === 'delayed_flights'
                ? `${(p.value / 1000).toFixed(0)}rb`
                : `${Number(p.value).toFixed(1)}${activeMetric.unit}`,
          },
        },
      ],
    };
  }, [rows, metric, activeMetric, selectedAirline, isMobile]);

  const onEvents = useMemo(
    () => ({
      click: (params) => {
        const ordered = [...rows].reverse();
        const clicked = ordered[params.dataIndex];
        if (clicked && onSelectAirline) {
          onSelectAirline(selectedAirline === clicked.airline_code ? 'ALL' : clicked.airline_code);
        }
      },
    }),
    [rows, selectedAirline, onSelectAirline],
  );

  return (
    <div className="surface-card rounded-2xl p-4 sm:p-6 lg:p-7 flex flex-col">
      <div className="flex flex-col gap-3 mb-6">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div>
            <h2 className="text-[15px] sm:text-base font-bold text-slate-900">
              Peringkat Keterlambatan per Maskapai
            </h2>
            <p className="text-xs sm:text-[13px] text-slate-600 mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1">
              <span>Tap batang untuk cross-filter</span>
              <span className="inline-flex items-center gap-1 text-orange-700 font-medium">
                <span className="w-2 h-2 rounded-full bg-orange-600 inline-block" />3 tertinggi
              </span>
            </p>
          </div>

          <div className="grid grid-cols-2 sm:inline-flex rounded-xl bg-slate-100 p-1 gap-1 sm:gap-0.5 shrink-0">
            {METRICS.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setMetric(m.id)}
                className={`px-2.5 py-1.5 sm:py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  metric === m.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <EChart
        option={option}
        loading={loading}
        onEvents={onEvents}
        className="w-full h-[460px] sm:h-[540px]"
      />
    </div>
  );
}
