import { useMemo, useState } from 'react';
import * as echarts from 'echarts';
import * as topojson from 'topojson-client';
import statesAtlas from 'us-atlas/states-10m.json';
import { Lock, Move } from 'lucide-react';
import EChart from './EChart';
import { formatMinutes, formatNumber, formatPercent } from '../api/client';
import { useViewport } from '../hooks/useViewport';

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
  const { isMobile } = useViewport();
  const [mobileZoomEnabled, setMobileZoomEnabled] = useState(false);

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

  // Rentang warna dihitung dari data aktif agar tidak terpotong saat filter berubah
  const rateRange = useMemo(() => {
    const rates = geoPoints.map((p) => p.value[2]);
    if (!rates.length) return { min: 0, max: 30 };
    const lo = Math.floor(Math.min(...rates));
    return { min: lo, max: Math.max(Math.ceil(Math.max(...rates)), lo + 1) };
  }, [geoPoints]);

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
        min: rateRange.min,
        max: rateRange.max,
        dimension: 2,
        calculable: false,
        orient: 'horizontal',
        left: 'center',
        bottom: 12,
        itemWidth: isMobile ? 10 : 14,
        itemHeight: isMobile ? 96 : 130,
        text: ['Tinggi (%)', 'Rendah (%)'],
        textStyle: { color: '#64748b', fontSize: 10.5 },
        inRange: {
          color: ['#fde68a', '#f59e0b', '#ea580c', '#991b1b'],
        },
      },
      geo: {
        map: 'USA_CONTIGUOUS',
        top: 24,
        bottom: 72,
        roam: isMobile ? mobileZoomEnabled : true,
        zoom: isMobile ? 1.12 : 1.18,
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
            const minSz = isMobile ? 5 : 6;
            const maxSz = isMobile ? 20 : 28;
            return Math.max(minSz, Math.min(maxSz, minSz + ratio * (maxSz - minSz)));
          },
          itemStyle: {
            borderColor: '#ffffff',
            borderWidth: 1.2,
            opacity: 0.9,
          },
          label: {
            show: true,
            formatter: (p) =>
              p.data.value[3] >= maxFlights * (isMobile ? 0.35 : 0.25) || p.data.name === selectedAirport
                ? p.data.name
                : '',
            position: 'top',
            color: '#0f172a',
            fontSize: isMobile ? 9.5 : 10.5,
            fontWeight: 700,
          },
        },
      ],
    };
  }, [geoPoints, maxFlights, rateRange, selectedAirport, isMobile, mobileZoomEnabled]);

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
    <div className="surface-card rounded-2xl p-4 sm:p-6 lg:p-7 flex flex-col h-full">
      <div className="flex flex-wrap items-start justify-between gap-2.5 mb-5">
        <div className="min-w-0">
          <h2 className="text-[15px] sm:text-base font-bold text-slate-900 leading-snug">
            Peta Sebaran Bandara AS ({role === 'origin' ? 'Asal' : 'Tujuan'})
          </h2>
          <p className="text-xs sm:text-[13px] text-slate-600 mt-0.5">
            Ukuran titik = volume • Warna = % delay ≥15 mnt (kuning → merah) • 48 state daratan
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {isMobile && (
            <button
              type="button"
              onClick={() => setMobileZoomEnabled((v) => !v)}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition ${
                mobileZoomEnabled
                  ? 'bg-blue-50 border-blue-200 text-blue-700'
                  : 'bg-slate-50 border-slate-200 text-slate-600'
              }`}
            >
              {mobileZoomEnabled ? <Move className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
              <span>{mobileZoomEnabled ? 'Zoom Aktif' : 'Kunci Scroll'}</span>
            </button>
          )}
          <span className="text-xs font-mono-num font-medium text-slate-600 bg-slate-100 px-2.5 py-1 rounded-lg">
            {geoPoints.length} bandara
          </span>
        </div>
      </div>

      <EChart
        option={option}
        loading={loading}
        onEvents={onEvents}
        className="w-full h-[340px] sm:h-[540px]"
      />
    </div>
  );
}
