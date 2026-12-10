import { useMemo } from 'react';
import EChart from './EChart';
import { formatCompact, formatMinutes, formatNumber, formatPercent } from '../api/client';

const DAY_LABELS = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'];

export default function HourlyRiskHeatmap({ data, loading, selectedHour, onSelectHour }) {
  const hourly = data?.hourly || [];
  const heatmap = data?.heatmap || [];

  const hourlyOption = useMemo(() => {
    const hours = hourly.map((h) => `${String(h.dep_hour).padStart(2, '0')}:00`);
    return {
      backgroundColor: 'transparent',
      tooltip: {
        trigger: 'axis',
        backgroundColor: '#ffffff',
        borderColor: '#e2e8f0',
        borderWidth: 1,
        textStyle: { color: '#0f172a', fontSize: 12 },
        extraCssText: 'box-shadow: 0 8px 24px rgba(15,23,42,0.1); border-radius: 10px;',
        formatter: (params) => {
          const idx = params?.[0]?.dataIndex;
          const row = hourly[idx];
          if (!row) return '';
          return `
            <div style="font-weight:700;color:#0f172a;margin-bottom:6px">Jam ${String(row.dep_hour).padStart(2, '0')}:00–${String(row.dep_hour).padStart(2, '0')}:59</div>
            <div>Risiko Terlambat ≥15 mnt: <b style="color:#dc2626">${formatPercent(row.delay_rate_pct, 2)}</b></div>
            <div>Rata-rata Arrival Delay: <b style="color:#d97706">${formatMinutes(row.avg_arrival_delay, 2)}</b></div>
            <div>Volume Penerbangan: <b style="color:#2563eb">${formatNumber(row.total_flights)}</b></div>
            <div>Pembatalan: <b>${formatPercent(row.cancel_rate_pct, 2)}</b></div>
          `;
        },
      },
      legend: {
        top: 0,
        right: 8,
        textStyle: { color: '#475569', fontSize: 11 },
      },
      grid: { top: 34, left: 48, right: 54, bottom: 26 },
      xAxis: {
        type: 'category',
        data: hours,
        axisLabel: { color: '#64748b', fontSize: 11 },
        axisLine: { lineStyle: { color: '#e2e8f0' } },
      },
      yAxis: [
        {
          type: 'value',
          name: 'Risiko (%)',
          nameTextStyle: { color: '#64748b', fontSize: 11 },
          axisLabel: { color: '#64748b', fontSize: 11, formatter: '{value}%' },
          splitLine: { lineStyle: { color: '#f1f5f9' } },
        },
        {
          type: 'value',
          name: 'Volume',
          nameTextStyle: { color: '#94a3b8', fontSize: 11 },
          axisLabel: { color: '#94a3b8', fontSize: 10, formatter: (v) => formatCompact(v) },
          splitLine: { show: false },
        },
      ],
      series: [
        {
          name: 'Volume Penerbangan',
          type: 'bar',
          yAxisIndex: 1,
          barMaxWidth: 16,
          data: hourly.map((h) => ({
            value: h.total_flights,
            itemStyle: {
              borderRadius: [4, 4, 0, 0],
              color:
                selectedHour !== 'ALL' && Number(selectedHour) === h.dep_hour
                  ? '#93c5fd'
                  : '#e2e8f0',
            },
          })),
        },
        {
          name: 'Risiko Terlambat (%)',
          type: 'line',
          yAxisIndex: 0,
          smooth: 0.35,
          symbolSize: 6,
          lineStyle: { width: 2.5, color: '#2563eb' },
          itemStyle: { color: '#2563eb' },
          areaStyle: {
            color: {
              type: 'linear',
              x: 0,
              y: 0,
              x2: 0,
              y2: 1,
              colorStops: [
                { offset: 0, color: 'rgba(37, 99, 235, 0.16)' },
                { offset: 1, color: 'rgba(37, 99, 235, 0.01)' },
              ],
            },
          },
          data: hourly.map((h) => Number(h.delay_rate_pct.toFixed(2))),
          markPoint: {
            symbolSize: 42,
            label: { color: '#fff', fontSize: 10, fontWeight: 700 },
            itemStyle: { color: '#dc2626' },
            data: [{ type: 'max', name: 'Puncak' }],
          },
        },
      ],
    };
  }, [hourly, selectedHour]);

  const heatmapOption = useMemo(() => {
    const hours = Array.from({ length: 24 }, (_, i) => `${String(i).padStart(2, '0')}`);
    const values = heatmap.map((cell) => [
      cell.dep_hour,
      cell.day_of_week - 1,
      Number(cell.delay_rate_pct.toFixed(1)),
      cell.total_flights,
      Number((cell.avg_arrival_delay ?? 0).toFixed(1)),
    ]);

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
          const [hr, dowIdx, rate, total, avgDel] = p.value;
          return `
            <div style="font-weight:700;color:#0f172a;margin-bottom:4px">${DAY_LABELS[dowIdx]} • ${String(hr).padStart(2, '0')}:00</div>
            <div>Risiko Terlambat: <b style="color:#dc2626">${rate}%</b></div>
            <div>Rata-rata Delay: <b style="color:#d97706">${avgDel} mnt</b></div>
            <div>Total Penerbangan: <b>${formatNumber(total)}</b></div>
          `;
        },
      },
      grid: { top: 10, left: 56, right: 14, bottom: 52 },
      xAxis: {
        type: 'category',
        data: hours,
        axisLabel: { color: '#64748b', fontSize: 10 },
        axisLine: { lineStyle: { color: '#e2e8f0' } },
      },
      yAxis: {
        type: 'category',
        data: DAY_LABELS,
        inverse: true,
        axisLabel: { color: '#334155', fontSize: 11 },
        axisLine: { lineStyle: { color: '#e2e8f0' } },
      },
      visualMap: {
        min: 5,
        max: 32,
        dimension: 2,
        calculable: false,
        orient: 'horizontal',
        left: 'center',
        bottom: 4,
        text: ['Tinggi (%)', 'Rendah (%)'],
        textStyle: { color: '#64748b', fontSize: 10 },
        inRange: {
          color: ['#eff6ff', '#93c5fd', '#fbbf24', '#ef4444'],
        },
      },
      series: [
        {
          name: 'Risiko Delay (%)',
          type: 'heatmap',
          data: values,
          itemStyle: {
            borderColor: '#ffffff',
            borderWidth: 2,
            borderRadius: 4,
          },
          emphasis: {
            itemStyle: { borderColor: '#0f172a', borderWidth: 1.5 },
          },
        },
      ],
    };
  }, [heatmap]);

  const onHourlyEvents = useMemo(
    () => ({
      click: (params) => {
        const clicked = hourly[params.dataIndex];
        if (clicked && onSelectHour) {
          onSelectHour(
            selectedHour !== 'ALL' && Number(selectedHour) === clicked.dep_hour
              ? 'ALL'
              : String(clicked.dep_hour),
          );
        }
      },
    }),
    [hourly, selectedHour, onSelectHour],
  );

  return (
    <section className="grid grid-cols-1 xl:grid-cols-12 gap-6">
      <div className="xl:col-span-7 surface-card rounded-2xl p-5 flex flex-col">
        <div className="mb-3">
          <h2 className="text-sm font-bold text-slate-900">
            Profil Risiko Keterlambatan per Jam Keberangkatan (00:00–23:00)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Klik jam untuk filter • Risiko meningkat stabil menuju puncak sore–malam
          </p>
        </div>
        <EChart option={hourlyOption} loading={loading} onEvents={onHourlyEvents} className="w-full h-[310px]" />
      </div>

      <div className="xl:col-span-5 surface-card rounded-2xl p-5 flex flex-col">
        <div className="mb-3">
          <h2 className="text-sm font-bold text-slate-900">Heatmap Risiko: Jam × Hari dalam Minggu</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Perbandingan intensitas keterlambatan berdasarkan kombinasi hari dan jam
          </p>
        </div>
        <EChart option={heatmapOption} loading={loading} className="w-full h-[310px]" />
      </div>
    </section>
  );
}
