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
      iconClass: 'bg-blue-50 text-blue-600',
    },
    {
      label: 'Tingkat Keterlambatan (≥15 mnt)',
      value: formatPercent(kpi.delay_rate_pct, 2),
      sub: `${formatCompact(kpi.delayed_flights)} terlambat • Rata-rata ${formatMinutes(kpi.avg_arrival_delay)}`,
      icon: Clock,
      valueClass: 'text-amber-600',
      iconClass: 'bg-amber-50 text-amber-600',
    },
    {
      label: 'Tingkat Pembatalan',
      value: formatPercent(kpi.cancel_rate_pct, 2),
      sub: `${formatNumber(kpi.cancelled_flights)} dibatalkan • Avg saat telat: ${formatMinutes(kpi.avg_delay_when_delayed)}`,
      icon: XCircle,
      valueClass: 'text-rose-600',
      iconClass: 'bg-rose-50 text-rose-600',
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
      iconClass: 'bg-orange-50 text-orange-600',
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
      iconClass: 'bg-indigo-50 text-indigo-600',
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
      iconClass: 'bg-rose-50 text-rose-600',
    },
  ];

  return (
    <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-5">
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <div
            key={card.label}
            className="surface-card-interactive rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-2"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="text-xs font-semibold text-slate-600 leading-snug mb-1.5">
                  {card.label}
                </div>
                {loading ? (
                  <div className="h-8 w-36 bg-slate-100 rounded-lg animate-pulse my-1" />
                ) : (
                  <div
                    className={`text-xl sm:text-2xl font-extrabold font-mono-num tracking-tight leading-tight ${card.valueClass}`}
                  >
                    {card.value}
                  </div>
                )}
              </div>
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${card.iconClass}`}
              >
                <Icon className="w-[18px] h-[18px]" />
              </div>
            </div>

            <p className="mt-3.5 text-xs text-slate-600 leading-relaxed line-clamp-2" title={card.sub}>
              {loading ? 'Menghitung agregasi...' : card.sub}
            </p>
          </div>
        );
      })}
    </section>
  );
}
