import { useMemo } from 'react';
import EChart from './EChart';
import { formatCompact, formatMinutes, formatNumber, formatPercent } from '../api/client';
import { useViewport } from '../hooks/useViewport';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

export default function MonthlyTrendChart({ data, loading, selectedMonth, onSelectMonth }) {
  const { isMobile } = useViewport();
  const items = data?.items || [];

  const option = useMemo(() => {
    return {
      backgroundColor: 'transparent',
      tooltip: {
        trigger: 'axis',
        confine: true,
        backgroundColor: '#ffffff',
        borderColor: '#e2e8f0',
        borderWidth: 1,
        textStyle: { color: '#0f172a', fontSize: 12 },
        extraCssText: 'box-shadow: 0 8px 24px rgba(15,23,42,0.12); border-radius: 10px;',
        formatter: (params) => {
          const idx = params?.[0]?.dataIndex;
          const r = items[idx];
          if (!r) return '';
          return `
            <div style="font-weight:700;color:#0f172a;margin-bottom:6px">${MONTHS[r.month - 1]} 2015</div>
            <div>Total Penerbangan: <b style="color:#2563eb">${formatNumber(r.total_flights)}</b></div>
            <div>Terlambat ≥15 mnt: <b style="color:#d97706">${formatPercent(r.delay_rate_pct, 2)}</b></div>
            <div>Rata-rata Delay: <b>${formatMinutes(r.avg_arrival_delay, 2)}</b></div>
            <div>Pembatalan: <b style="color:#e11d48">${formatPercent(r.cancel_rate_pct, 2)}</b> (${formatNumber(r.cancelled_flights)})</div>
          `;
        },
      },
      legend: {
        top: 0,
        left: 'center',
        itemGap: isMobile ? 10 : 16,
        textStyle: { color: '#475569', fontSize: isMobile ? 10.5 : 11.5 },
      },
      grid: {
        top: isMobile ? 48 : 42,
        left: isMobile ? 38 : 50,
        right: isMobile ? 38 : 54,
        bottom: 26,
      },
      xAxis: {
        type: 'category',
        data: items.map((r) => MONTHS[r.month - 1]),
        axisLabel: {
          color: '#475569',
          fontSize: isMobile ? 10 : 11.5,
          interval: 0,
        },
        axisLine: { lineStyle: { color: '#e2e8f0' } },
        axisTick: { show: false },
      },
      yAxis: [
        {
          type: 'value',
          name: isMobile ? '' : 'Persentase (%)',
          nameTextStyle: { color: '#64748b', fontSize: 11 },
          axisLabel: { color: '#64748b', fontSize: isMobile ? 10 : 11, formatter: '{value}%' },
          splitLine: { lineStyle: { color: '#f1f5f9' } },
        },
        {
          type: 'value',
          name: isMobile ? '' : 'Volume',
          nameTextStyle: { color: '#94a3b8', fontSize: 11 },
          axisLabel: { color: '#94a3b8', fontSize: 10, formatter: (v) => formatCompact(v) },
          splitLine: { show: false },
        },
      ],
      series: [
        {
          name: isMobile ? 'Volume' : 'Volume Penerbangan',
          type: 'bar',
          yAxisIndex: 1,
          barMaxWidth: isMobile ? 14 : 22,
          data: items.map((r) => ({
            value: r.total_flights,
            itemStyle: {
              borderRadius: [5, 5, 0, 0],
              color:
                selectedMonth !== 'ALL' && Number(selectedMonth) === r.month
                  ? '#93c5fd'
                  : '#e2e8f0',
            },
          })),
        },
        {
          name: isMobile ? 'Delay (%)' : 'Terlambat ≥15 mnt (%)',
          type: 'line',
          yAxisIndex: 0,
          smooth: false,
          symbolSize: 6,
          lineStyle: { width: 2.5, color: '#d97706' },
          itemStyle: { color: '#d97706' },
          data: items.map((r) => Number(r.delay_rate_pct.toFixed(2))),
        },
        {
          name: isMobile ? 'Batal (%)' : 'Pembatalan (%)',
          type: 'line',
          yAxisIndex: 0,
          smooth: false,
          symbolSize: 5,
          lineStyle: { width: 2, color: '#e11d48', type: 'dashed' },
          itemStyle: { color: '#e11d48' },
          data: items.map((r) => Number(r.cancel_rate_pct.toFixed(2))),
        },
      ],
    };
  }, [items, selectedMonth, isMobile]);

  const onEvents = useMemo(
    () => ({
      click: (params) => {
        const clicked = items[params.dataIndex];
        if (clicked && onSelectMonth) {
          onSelectMonth(
            selectedMonth !== 'ALL' && Number(selectedMonth) === clicked.month
              ? 'ALL'
              : String(clicked.month),
          );
        }
      },
    }),
    [items, selectedMonth, onSelectMonth],
  );

  return (
    <div className="surface-card rounded-2xl p-4 sm:p-5 lg:p-6 flex flex-col h-full">
      <div className="mb-3">
        <h2 className="text-[15px] sm:text-base font-bold text-slate-900 leading-snug">
          Tren Bulanan Keterlambatan &amp; Pembatalan (2015)
        </h2>
        <p className="text-xs sm:text-[13px] text-slate-600 mt-0.5">
          Tap bulan untuk filter • Puncak terlihat pada musim dingin (Feb) &amp; panas (Jun)
        </p>
      </div>
      <EChart
        option={option}
        loading={loading}
        onEvents={onEvents}
        className="w-full h-[280px] sm:h-[300px]"
      />
    </div>
  );
}
