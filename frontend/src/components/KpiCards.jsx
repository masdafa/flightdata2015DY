import { Plane, Clock, AlertTriangle, XCircle, Building2, Flame } from 'lucide-react';
import { formatCompact, formatMinutes, formatNumber, formatPercent } from '../api/client';

export default function KpiCards({ summary, loading }) {
  const kpi = summary?.kpis || {};
  const highlights = summary?.highlights || {};

  const cards = [
    {
      label: 'Total Penerbangan',
      value: formatNumber(kpi.total_flights),
      sub: `${formatCompact(kpi.operated_flights)} beroperasi • ${formatNumber(kpi.diverted_flights)} dialihkan`,
      icon: Plane,
      valueClass: 'text-slate-900',
    },
    {
      label: 'Tingkat Keterlambatan (≥15 mnt)',
      value: formatPercent(kpi.delay_rate_pct, 2),
      sub: `${formatCompact(kpi.delayed_flights)} terlambat • Rata-rata ${formatMinutes(kpi.avg_arrival_delay)}`,
      icon: Clock,
      valueClass: 'text-amber-600',
    },
    {
      label: 'Tingkat Pembatalan',
      value: formatPercent(kpi.cancel_rate_pct, 2),
      sub: `${formatNumber(kpi.cancelled_flights)} dibatalkan • Delay rata-rata yg telat: ${formatMinutes(kpi.avg_delay_when_delayed)}`,
      icon: XCircle,
      valueClass: 'text-rose-600',
    },
    {
      label: 'Maskapai Paling Sering Terlambat',
      value: highlights.worst_airline
        ? `${highlights.worst_airline.airline_code} (${formatPercent(highlights.worst_airline.delay_rate_pct, 1)})`
        : '—',
      sub: highlights.worst_airline
        ? `${highlights.worst_airline.airline_name} • Avg ${formatMinutes(highlights.worst_airline.avg_arrival_delay)}`
        : 'Tidak cukup data',
      icon: AlertTriangle,
      valueClass: 'text-slate-900',
    },
    {
      label: 'Bandara Paling Sering Terlambat',
      value: highlights.worst_airport
        ? `${highlights.worst_airport.iata_code} (${formatPercent(highlights.worst_airport.delay_rate_pct, 1)})`
        : '—',
      sub: highlights.worst_airport
        ? `${highlights.worst_airport.city}, ${highlights.worst_airport.state} — ${highlights.worst_airport.airport_name}`
        : 'Min. volume tidak terpenuhi',
      icon: Building2,
      valueClass: 'text-slate-900',
    },
    {
      label: 'Jam Risiko Tertinggi',
      value: highlights.peak_risk_hour
        ? `${String(highlights.peak_risk_hour.dep_hour).padStart(2, '0')}:00 (${formatPercent(highlights.peak_risk_hour.delay_rate_pct, 1)})`
        : '—',
      sub: highlights.peak_risk_hour
        ? `Avg ${formatMinutes(highlights.peak_risk_hour.avg_arrival_delay)} • Teraman: ${highlights.safest_hour ? `${String(highlights.safest_hour.dep_hour).padStart(2, '0')}:00 (${formatPercent(highlights.safest_hour.delay_rate_pct, 1)})` : '—'}`
        : 'Tidak cukup data',
      icon: Flame,
      valueClass: 'text-rose-600',
    },
  ];

  return (
    <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <div
            key={card.label}
            className="surface-card rounded-2xl p-5 transition hover:border-slate-300"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="text-xs font-medium text-slate-500 truncate mb-1.5">
                  {card.label}
                </div>
                {loading ? (
                  <div className="h-8 w-36 bg-slate-100 rounded-lg animate-pulse my-1" />
                ) : (
                  <div className={`text-2xl font-bold font-mono-num tracking-tight truncate ${card.valueClass}`}>
                    {card.value}
                  </div>
                )}
                <p className="mt-2 text-xs text-slate-500 truncate" title={card.sub}>
                  {loading ? 'Menghitung agregasi...' : card.sub}
                </p>
              </div>
              <div className="w-9 h-9 rounded-xl bg-slate-100 text-slate-500 flex items-center justify-center shrink-0">
                <Icon className="w-4 h-4" />
              </div>
            </div>
          </div>
        );
      })}
    </section>
  );
}
