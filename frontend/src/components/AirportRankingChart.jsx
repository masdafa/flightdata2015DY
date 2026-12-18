import { useMemo } from 'react';
import EChart from './EChart';
import { formatMinutes, formatNumber, formatPercent } from '../api/client';
import { useViewport } from '../hooks/useViewport';

export default function AirportRankingChart({
  data,
  loading,
  role,
  onRoleChange,
  minFlights,
  onMinFlightsChange,
  selectedAirport,
  onSelectAirport,
}) {
  const { isMobile } = useViewport();
  const top15 = useMemo(() => (data?.items || []).slice(0, 15), [data]);

  const option = useMemo(() => {
    const ordered = [...top15].reverse();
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
          const r = ordered[item.dataIndex];
          return `
            <div style="font-weight:700;color:#0f172a;margin-bottom:3px">${r.iata_code} — ${r.airport_name}</div>
            <div style="color:#64748b;font-size:11px;margin-bottom:6px">${r.city}, ${r.state}</div>
            <div>Volume Penerbangan: <b>${formatNumber(r.total_flights)}</b></div>
            <div>Terlambat ≥15 mnt: <b style="color:#d97706">${formatPercent(r.delay_rate_pct, 2)}</b></div>
            <div>Rata-rata Delay: <b style="color:#2563eb">${formatMinutes(r.avg_arrival_delay, 2)}</b></div>
            <div>Pembatalan: <b style="color:#e11d48">${formatPercent(r.cancel_rate_pct, 2)}</b></div>
          `;
        },
      },
      grid: {
        top: 16,
        left: isMobile ? 96 : 150,
        right: isMobile ? 46 : 56,
        bottom: 32,
      },
      xAxis: {
        type: 'value',
        axisLabel: { color: '#64748b', fontSize: isMobile ? 10 : 11, formatter: '{value}%' },
        splitLine: { lineStyle: { color: '#f1f5f9' } },
      },
      yAxis: {
        type: 'category',
        data: ordered.map((r) => `${r.iata_code} · ${r.city || r.airport_name}`),
        axisLabel: {
          color: '#1e293b',
          fontSize: isMobile ? 10.5 : 12,
          width: isMobile ? 86 : 138,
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
            const isSelected = selectedAirport === r.iata_code;
            const isTop3 = idx >= ordered.length - 3;
            return {
              value: Number(r.delay_rate_pct.toFixed(2)),
              itemStyle: {
                borderRadius: [0, 6, 6, 0],
                color: isSelected ? '#1d4ed8' : isTop3 ? '#ea580c' : '#3b82f6',
                opacity: selectedAirport && !isSelected ? 0.35 : 0.92,
              },
            };
          }),
          label: {
            show: true,
            position: 'right',
            color: '#334155',
            fontSize: isMobile ? 10 : 11,
            fontFamily: 'JetBrains Mono, monospace',
            formatter: (p) => `${Number(p.value).toFixed(1)}%`,
          },
        },
      ],
    };
  }, [top15, selectedAirport, isMobile]);

  const onEvents = useMemo(
    () => ({
      click: (params) => {
        const ordered = [...top15].reverse();
        const clicked = ordered[params.dataIndex];
        if (clicked && onSelectAirport) {
          onSelectAirport(selectedAirport === clicked.iata_code ? 'ALL' : clicked.iata_code);
        }
      },
    }),
    [top15, selectedAirport, onSelectAirport],
  );

  return (
    <div className="surface-card rounded-2xl p-4 sm:p-6 lg:p-7 flex flex-col">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 mb-6">
        <div>
          <h2 className="text-[15px] sm:text-base font-bold text-slate-900">
            Top 15 Bandara Paling Sering Terlambat
          </h2>
          <p className="text-xs sm:text-[13px] text-slate-600 mt-0.5">
            Delay ≥15 menit ({formatNumber(data?.items?.length || 0)} bandara memenuhi syarat) • Oranye = 3 tertinggi
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="inline-flex rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => onRoleChange('origin')}
              className={`px-3 py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
                role === 'origin' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Asal
            </button>
            <button
              type="button"
              onClick={() => onRoleChange('destination')}
              className={`px-3 py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
                role === 'destination' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Tujuan
            </button>
          </div>

          <select
            value={minFlights}
            onChange={(e) => onMinFlightsChange(Number(e.target.value))}
            aria-label="Minimum volume penerbangan bandara"
            className="flex-1 sm:flex-none min-h-[34px] bg-white border border-slate-300 text-slate-800 text-xs font-medium rounded-xl px-2.5 py-1.5 focus:outline-none focus:border-blue-600"
          >
            <option value={1000}>Min 1.000 flight</option>
            <option value={5000}>Min 5.000 flight</option>
            <option value={15000}>Min 15.000 flight</option>
            <option value={50000}>Min 50.000 (Hub)</option>
          </select>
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
