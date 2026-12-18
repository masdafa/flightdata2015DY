import { useMemo } from 'react';
import EChart from './EChart';
import { formatCompact, formatMinutes, formatNumber, formatPercent } from '../api/client';
import { useViewport } from '../hooks/useViewport';

const DAY_LABELS_FULL = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'];
const DAY_LABELS_SHORT = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];

export default function HourlyRiskHeatmap({ data, loading, selectedHour, onSelectHour }) {
  const { isMobile } = useViewport();
  const hourly = data?.hourly || [];
  const heatmap = data?.heatmap || [];

  const hourlyOption = useMemo(() => {
    const hours = hourly.map((h) =>
      isMobile
        ? String(h.dep_hour).padStart(2, '0')
        : `${String(h.dep_hour).padStart(2, '0')}:00`,
    );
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
        left: 'center',
        itemGap: isMobile ? 12 : 18,
        textStyle: { color: '#475569', fontSize: isMobile ? 11 : 12 },
      },
      grid: {
        top: isMobile ? 40 : 42,
        left: isMobile ? 38 : 50,
        right: isMobile ? 38 : 54,
        bottom: 28,
      },
      xAxis: {
        type: 'category',
        data: hours,
        axisLabel: {
          color: '#475569',
          fontSize: isMobile ? 10 : 11,
          interval: isMobile ? 2 : 1,
        },
        axisLine: { lineStyle: { color: '#e2e8f0' } },
        axisTick: { show: false },
      },
      yAxis: [
        {
          type: 'value',
          name: isMobile ? '' : 'Risiko (%)',
          nameTextStyle: { color: '#64748b', fontSize: 11 },
          axisLabel: { color: '#64748b', fontSize: isMobile ? 10 : 11, formatter: '{value}%' },
          splitLine: { lineStyle: { color: '#f1f5f9' } },
        },
        {
          type: 'value',
          name: isMobile ? '' : 'Volume',
          nameTextStyle: { color: '#94a3b8', fontSize: 11 },
          axisLabel: {
            color: '#94a3b8',
            fontSize: 10,
            formatter: (v) => formatCompact(v),
          },
          splitLine: { show: false },
        },
      ],
      series: [
        {
          name: isMobile ? 'Volume' : 'Volume Penerbangan',
          type: 'bar',
          yAxisIndex: 1,
          barMaxWidth: isMobile ? 10 : 16,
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
          name: isMobile ? 'Risiko Delay (%)' : 'Risiko Terlambat (%)',
          type: 'line',
          yAxisIndex: 0,
          smooth: false,
          symbolSize: isMobile ? 5 : 6,
          lineStyle: { width: 2.5, color: '#d97706' },
          itemStyle: { color: '#d97706' },
          areaStyle: {
            color: {
              type: 'linear',
              x: 0,
              y: 0,
              x2: 0,
              y2: 1,
              colorStops: [
                { offset: 0, color: 'rgba(217, 119, 6, 0.18)' },
                { offset: 1, color: 'rgba(217, 119, 6, 0.01)' },
              ],
            },
          },
          data: hourly.map((h) => Number(h.delay_rate_pct.toFixed(2))),
          markPoint: {
            symbolSize: isMobile ? 36 : 42,
            label: { color: '#fff', fontSize: isMobile ? 9.5 : 10, fontWeight: 700 },
            itemStyle: { color: '#dc2626' },
            data: [{ type: 'max', name: 'Puncak' }],
          },
        },
      ],
    };
  }, [hourly, selectedHour, isMobile]);

  const heatmapOption = useMemo(() => {
    const hours = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'));
    const rates = heatmap.map((c) => Number(c.delay_rate_pct)).filter((v) => Number.isFinite(v));
    const heatRange = rates.length
      ? { min: Math.floor(Math.min(...rates)), max: Math.max(Math.ceil(Math.max(...rates)), Math.floor(Math.min(...rates)) + 1) }
      : { min: 0, max: 30 };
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
        confine: true,
        backgroundColor: '#ffffff',
        borderColor: '#e2e8f0',
        borderWidth: 1,
        textStyle: { color: '#0f172a', fontSize: 12 },
        extraCssText: 'box-shadow: 0 8px 24px rgba(15,23,42,0.12); border-radius: 10px;',
        formatter: (p) => {
          const [hr, dowIdx, rate, total, avgDel] = p.value;
          return `
            <div style="font-weight:700;color:#0f172a;margin-bottom:4px">${DAY_LABELS_FULL[dowIdx]} • ${String(hr).padStart(2, '0')}:00</div>
            <div>Risiko Terlambat: <b style="color:#dc2626">${rate}%</b></div>
            <div>Rata-rata Delay: <b style="color:#d97706">${avgDel} mnt</b></div>
            <div>Total Penerbangan: <b>${formatNumber(total)}</b></div>
          `;
        },
      },
      grid: {
        top: 10,
        left: isMobile ? 38 : 58,
        right: isMobile ? 8 : 14,
        bottom: 54,
      },
      xAxis: {
        type: 'category',
        data: hours,
        axisLabel: {
          color: '#64748b',
          fontSize: 10,
          interval: isMobile ? 2 : 1,
        },
        axisLine: { lineStyle: { color: '#e2e8f0' } },
        axisTick: { show: false },
      },
      yAxis: {
        type: 'category',
        data: isMobile ? DAY_LABELS_SHORT : DAY_LABELS_FULL,
        inverse: true,
        axisLabel: { color: '#334155', fontSize: isMobile ? 10.5 : 11.5, fontWeight: 500 },
        axisLine: { lineStyle: { color: '#e2e8f0' } },
        axisTick: { show: false },
      },
      visualMap: {
        min: heatRange.min,
        max: heatRange.max,
        dimension: 2,
        calculable: false,
        orient: 'horizontal',
        left: 'center',
        bottom: 4,
        itemWidth: isMobile ? 10 : 14,
        itemHeight: isMobile ? 96 : 130,
        text: ['Tinggi (%)', 'Rendah (%)'],
        textStyle: { color: '#64748b', fontSize: 10.5 },
        inRange: {
          color: ['#fef3c7', '#fcd34d', '#f97316', '#b91c1c'],
        },
      },
      series: [
        {
          name: 'Risiko Delay (%)',
          type: 'heatmap',
          data: values,
          itemStyle: {
            borderColor: '#ffffff',
            borderWidth: isMobile ? 1 : 2,
            borderRadius: isMobile ? 2 : 4,
          },
          emphasis: {
            itemStyle: { borderColor: '#0f172a', borderWidth: 1.5 },
          },
        },
      ],
    };
  }, [heatmap, isMobile]);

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
    <section className="grid grid-cols-1 xl:grid-cols-12 gap-5 sm:gap-6">
      <div className="xl:col-span-7 surface-card rounded-2xl p-4 sm:p-5 lg:p-6 flex flex-col">
        <div className="mb-3">
          <h2 className="text-[15px] sm:text-base font-bold text-slate-900 leading-snug">
            Profil Risiko Keterlambatan per Jam (00:00–23:00)
          </h2>
          <p className="text-xs sm:text-[13px] text-slate-600 mt-1">
            Tap/klik titik jam untuk memfilter • Risiko cenderung naik menuju puncak sore–malam
          </p>
        </div>
        <EChart
          option={hourlyOption}
          loading={loading}
          onEvents={onHourlyEvents}
          className="w-full h-[270px] sm:h-[310px]"
        />
      </div>

      <div className="xl:col-span-5 surface-card rounded-2xl p-4 sm:p-5 lg:p-6 flex flex-col">
        <div className="mb-3">
          <h2 className="text-[15px] sm:text-base font-bold text-slate-900 leading-snug">
            Heatmap Risiko: Jam × Hari
          </h2>
          <p className="text-xs sm:text-[13px] text-slate-600 mt-1">
            Intensitas persentase keterlambatan berdasarkan hari dan jam keberangkatan
          </p>
        </div>
        <EChart option={heatmapOption} loading={loading} className="w-full h-[270px] sm:h-[310px]" />
      </div>
    </section>
  );
}
