import { useMemo, useState } from 'react';
import EChart from './EChart';
import { formatCompact, formatNumber } from '../api/client';
import { useViewport } from '../hooks/useViewport';

export default function DelayDistributionChart({ data, loading }) {
  const { isMobile } = useViewport();
  const [mode, setMode] = useState('histogram');
  const histogram = data?.histogram || [];
  const boxplot = data?.boxplot || [];

  const histOption = useMemo(() => {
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
          const idx = params?.[0]?.dataIndex;
          const b = histogram[idx];
          if (!b) return '';
          return `
            <div style="font-weight:700;color:#0f172a;margin-bottom:4px">Rentang Arrival Delay: ${b.label} menit</div>
            <div>Jumlah Penerbangan: <b style="color:#2563eb">${formatNumber(b.count)}</b></div>
            <div>Status DOT: <b style="color:${b.is_delayed_zone ? '#d97706' : '#059669'}">${b.is_delayed_zone ? 'Terlambat (≥15 mnt)' : 'Tepat Waktu (<15 mnt)'}</b></div>
          `;
        },
      },
      grid: {
        top: 16,
        left: isMobile ? 42 : 54,
        right: 14,
        bottom: isMobile ? 58 : 48,
      },
      xAxis: {
        type: 'category',
        data: histogram.map((b) => b.label),
        name: 'Menit Arrival Delay',
        nameLocation: 'middle',
        nameGap: isMobile ? 42 : 32,
        nameTextStyle: { color: '#64748b', fontSize: 11 },
        axisLabel: {
          color: '#475569',
          fontSize: isMobile ? 9.5 : 10.5,
          rotate: isMobile ? 35 : 20,
          interval: 0,
        },
        axisLine: { lineStyle: { color: '#e2e8f0' } },
      },
      yAxis: {
        type: 'value',
        axisLabel: { color: '#64748b', fontSize: 10.5, formatter: (v) => formatCompact(v) },
        splitLine: { lineStyle: { color: '#f1f5f9' } },
      },
      series: [
        {
          name: 'Frekuensi',
          type: 'bar',
          barCategoryGap: '14%',
          data: histogram.map((b) => ({
            value: b.count,
            itemStyle: {
              borderRadius: [4, 4, 0, 0],
              color: b.is_delayed_zone ? '#f59e0b' : '#2563eb',
            },
          })),
        },
      ],
    };
  }, [histogram, isMobile]);

  const boxOption = useMemo(() => {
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
        formatter: (p) => {
          const r = boxplot[p.dataIndex];
          if (!r) return '';
          return `
            <div style="font-weight:700;color:#0f172a;margin-bottom:4px">${r.airline_code} — ${r.airline_name}</div>
            <div>Whisker Atas: <b>${r.whisker_high} mnt</b></div>
            <div>Kuartil 3 (Q3): <b style="color:#d97706">${r.q3} mnt</b></div>
            <div>Median (Q2): <b style="color:#2563eb">${r.median} mnt</b></div>
            <div>Kuartil 1 (Q1): <b>${r.q1} mnt</b></div>
            <div>Whisker Bawah: <b>${r.whisker_low} mnt</b></div>
            <div>Mean: <b style="color:#e11d48">${r.mean} mnt</b> • Max ekstrem: <b>${r.max} mnt</b></div>
          `;
        },
      },
      grid: {
        top: 24,
        left: isMobile ? 38 : 48,
        right: 14,
        bottom: isMobile ? 40 : 30,
      },
      xAxis: {
        type: 'category',
        data: boxplot.map((r) => r.airline_code),
        axisLabel: {
          color: '#334155',
          fontSize: isMobile ? 10 : 11,
          fontWeight: 600,
          interval: 0,
          rotate: isMobile ? 35 : 0,
        },
        axisLine: { lineStyle: { color: '#e2e8f0' } },
      },
      yAxis: {
        type: 'value',
        name: isMobile ? 'Mnt' : 'Arrival Delay (mnt)',
        nameTextStyle: { color: '#64748b', fontSize: 11 },
        axisLabel: { color: '#64748b', fontSize: 10.5 },
        splitLine: { lineStyle: { color: '#f1f5f9' } },
      },
      series: [
        {
          name: 'Boxplot Arrival Delay',
          type: 'boxplot',
          data: boxplot.map((r) => [r.whisker_low, r.q1, r.median, r.q3, r.whisker_high]),
          itemStyle: {
            color: 'rgba(37, 99, 235, 0.16)',
            borderColor: '#2563eb',
            borderWidth: 1.6,
          },
        },
        {
          name: 'Mean',
          type: 'scatter',
          symbolSize: 6,
          itemStyle: { color: '#e11d48' },
          data: boxplot.map((r) => r.mean),
        },
      ],
    };
  }, [boxplot, isMobile]);

  return (
    <div className="surface-card rounded-2xl p-4 sm:p-5 lg:p-6 flex flex-col h-full">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 mb-3">
        <div>
          <h2 className="text-[15px] sm:text-base font-bold text-slate-900 leading-snug">
            {mode === 'histogram'
              ? 'Histogram Distribusi Arrival Delay'
              : 'Boxplot Arrival Delay per Maskapai'}
          </h2>
          <p className="text-xs sm:text-[13px] text-slate-600 mt-0.5">
            {mode === 'histogram'
              ? 'Biru = tepat waktu (<15 mnt) • Oranye = terlambat (≥15 mnt)'
              : 'Kuartil Q1–Q3, Median (garis), dan Mean (titik merah)'}
          </p>
        </div>

        <div className="inline-flex rounded-xl bg-slate-100 p-1 shrink-0 self-start">
          <button
            type="button"
            onClick={() => setMode('histogram')}
            className={`px-3 py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
              mode === 'histogram' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Histogram
          </button>
          <button
            type="button"
            onClick={() => setMode('boxplot')}
            className={`px-3 py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
              mode === 'boxplot' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Boxplot
          </button>
        </div>
      </div>

      <EChart
        option={mode === 'histogram' ? histOption : boxOption}
        loading={loading}
        className="w-full h-[280px] sm:h-[300px]"
      />
    </div>
  );
}
