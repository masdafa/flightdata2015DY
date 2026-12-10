import { useMemo } from 'react';
import * as echarts from 'echarts';
import * as topojson from 'topojson-client';
import statesAtlas from 'us-atlas/states-10m.json';
import EChart from './EChart';
import { formatMinutes, formatNumber, formatPercent } from '../api/client';

let mapRegistered = false;
function ensureUsMapRegistered() {
  if (mapRegistered) return;
  const statesGeo = topojson.feature(statesAtlas, statesAtlas.objects.states);
  statesGeo.features = statesGeo.features.filter((f) => {
    const id = Number(f.id);
    return id <= 56 && id !== 2 && id !== 15;
  });
  echarts.registerMap('USA_CONTIGUOUS', statesGeo);
  mapRegistered = true;
}

export default function AirportMapChart({ data, loading, role, selectedAirport, onSelectAirport }) {
  ensureUsMapRegistered();

  const geoPoints = useMemo(() => {
    const items = data?.items || [];
    return items
      .filter(
        (a) =>
          a.latitude !== null &&
          a.longitude !== null &&
          a.latitude >= 24 &&
          a.latitude <= 50 &&
          a.longitude >= -126 &&
          a.longitude <= -66,
      )
      .map((a) => ({
        name: a.iata_code,
        value: [a.longitude, a.latitude, Number(a.delay_rate_pct.toFixed(2)), a.total_flights],
        airport: a,
      }));
  }, [data]);

  const maxFlights = useMemo(() => Math.max(1, ...geoPoints.map((p) => p.value[3])), [geoPoints]);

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
        formatter: (params) => {
          const a = params?.data?.airport;
          if (!a) return '';
          return `
            <div style="font-weight:700;color:#0f172a;margin-bottom:3px">${a.iata_code} — ${a.airport_name}</div>
            <div style="color:#64748b;font-size:11px;margin-bottom:6px">${a.city}, ${a.state}</div>
            <div>Total Penerbangan: <b>${formatNumber(a.total_flights)}</b></div>
            <div>Terlambat ≥15 mnt: <b style="color:#d97706">${formatPercent(a.delay_rate_pct, 2)}</b></div>
            <div>Rata-rata Delay: <b style="color:#2563eb">${formatMinutes(a.avg_arrival_delay, 2)}</b></div>
            <div>Pembatalan: <b style="color:#e11d48">${formatPercent(a.cancel_rate_pct, 2)}</b></div>
          `;
        },
      },
      visualMap: {
        min: 10,
        max: 28,
        dimension: 2,
        calculable: false,
        orient: 'horizontal',
        left: 'center',
        bottom: 4,
        text: ['Tinggi (%)', 'Rendah (%)'],
        textStyle: { color: '#64748b', fontSize: 11 },
        inRange: {
          color: ['#059669', '#2563eb', '#f59e0b', '#dc2626'],
        },
      },
      geo: {
        map: 'USA_CONTIGUOUS',
        roam: true,
        zoom: 1.18,
        center: [-96.5, 38.2],
        itemStyle: {
          areaColor: '#f1f5f9',
          borderColor: '#cbd5e1',
          borderWidth: 1,
        },
        emphasis: {
          label: { show: false },
          itemStyle: { areaColor: '#e2e8f0' },
        },
      },
      series: [
        {
          name: 'Bandara AS',
          type: 'scatter',
          coordinateSystem: 'geo',
          data: geoPoints,
          symbolSize: (val) => {
            const ratio = Math.sqrt(val[3] / maxFlights);
            return Math.max(6, Math.min(28, 6 + ratio * 22));
          },
          itemStyle: {
            borderColor: '#ffffff',
            borderWidth: 1.2,
            opacity: 0.9,
          },
          label: {
            show: true,
            formatter: (p) => (p.data.value[3] >= maxFlights * 0.25 || p.data.name === selectedAirport ? p.data.name : ''),
            position: 'top',
            color: '#0f172a',
            fontSize: 10,
            fontWeight: 700,
          },
        },
      ],
    };
  }, [geoPoints, maxFlights, selectedAirport]);

  const onEvents = useMemo(
    () => ({
      click: (params) => {
        const code = params?.data?.airport?.iata_code;
        if (code && onSelectAirport) {
          onSelectAirport(selectedAirport === code ? 'ALL' : code);
        }
      },
    }),
    [selectedAirport, onSelectAirport],
  );

  return (
    <div className="surface-card rounded-2xl p-5 flex flex-col">
      <div className="flex items-start justify-between gap-3 mb-3">
        <div>
          <h2 className="text-sm font-bold text-slate-900">
            Peta Sebaran Keterlambatan Bandara AS ({role === 'origin' ? 'Asal' : 'Tujuan'})
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Ukuran titik = volume penerbangan • Warna = persentase keterlambatan ≥15 menit
          </p>
        </div>
        <span className="text-xs font-mono-num text-slate-500 bg-slate-100 px-2.5 py-1 rounded-lg shrink-0">
          {geoPoints.length} bandara
        </span>
      </div>

      <EChart option={option} loading={loading} onEvents={onEvents} className="w-full h-[360px]" />
    </div>
  );
}
