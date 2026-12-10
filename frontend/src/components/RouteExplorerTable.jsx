import { useState } from 'react';
import { ArrowRight, Search } from 'lucide-react';
import { formatMinutes, formatNumber, formatPercent } from '../api/client';

export default function RouteExplorerTable({ data, loading, sortBy, onSortByChange, onSelectRoute }) {
  const [search, setSearch] = useState('');
  const items = data?.items || [];

  const filtered = items.filter((r) => {
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return (
      r.origin_airport.toLowerCase().includes(q) ||
      r.dest_airport.toLowerCase().includes(q) ||
      (r.origin_city || '').toLowerCase().includes(q) ||
      (r.dest_city || '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="surface-card rounded-2xl p-5 flex flex-col">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 mb-4">
        <div>
          <h2 className="text-sm font-bold text-slate-900">Eksplorasi Rute Penerbangan (Origin → Destination)</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Klik baris rute untuk memfilter bandara asal
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari kode IATA / kota..."
              className="pl-8 pr-3 py-1.5 text-xs rounded-lg bg-white border border-slate-300 text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-blue-600 w-48"
            />
          </div>
          <select
            value={sortBy}
            onChange={(e) => onSortByChange(e.target.value)}
            className="bg-white border border-slate-300 text-slate-700 text-xs rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-blue-600"
          >
            <option value="delay_rate_pct">Urut: Persentase Delay Tertinggi</option>
            <option value="total_flights">Urut: Rute Terpadat</option>
            <option value="avg_arrival_delay">Urut: Rata-rata Delay Tertinggi</option>
            <option value="cancel_rate_pct">Urut: Pembatalan Tertinggi</option>
          </select>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <th className="py-2.5 px-3">Rute</th>
              <th className="py-2.5 px-3">Kota Asal → Tujuan</th>
              <th className="py-2.5 px-3 text-right">Total Flight</th>
              <th className="py-2.5 px-3 text-right">Terlambat ≥15 mnt</th>
              <th className="py-2.5 px-3 text-right">Avg Delay</th>
              <th className="py-2.5 px-3 text-right">Batal</th>
              <th className="py-2.5 px-3 text-right">Jarak (mil)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-xs">
            {loading ? (
              Array.from({ length: 5 }).map((_, i) => (
                <tr key={i}>
                  <td colSpan={7} className="py-3 px-3">
                    <div className="h-4 bg-slate-100 rounded animate-pulse" />
                  </td>
                </tr>
              ))
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-8 text-center text-slate-500">
                  Tidak ada rute yang cocok dengan filter saat ini.
                </td>
              </tr>
            ) : (
              filtered.slice(0, 15).map((r) => {
                const badgeColor =
                  r.delay_rate_pct >= 25
                    ? 'bg-rose-50 text-rose-700 border-rose-200'
                    : r.delay_rate_pct >= 18
                      ? 'bg-amber-50 text-amber-700 border-amber-200'
                      : 'bg-emerald-50 text-emerald-700 border-emerald-200';
                return (
                  <tr
                    key={`${r.origin_airport}-${r.dest_airport}`}
                    onClick={() => onSelectRoute && onSelectRoute(r.origin_airport)}
                    className="hover:bg-slate-50 transition cursor-pointer"
                  >
                    <td className="py-2.5 px-3 font-mono-num font-semibold text-slate-900 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="text-blue-700">{r.origin_airport}</span>
                        <ArrowRight className="w-3 h-3 text-slate-400" />
                        <span>{r.dest_airport}</span>
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-slate-600 max-w-[260px] truncate">
                      {r.origin_city || r.origin_airport} → {r.dest_city || r.dest_airport}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono-num text-slate-700">
                      {formatNumber(r.total_flights)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono-num">
                      <span className={`inline-block px-2 py-0.5 rounded-md border text-[11px] font-semibold ${badgeColor}`}>
                        {formatPercent(r.delay_rate_pct, 1)}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono-num text-slate-700">
                      {formatMinutes(r.avg_arrival_delay, 1)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono-num text-rose-600">
                      {formatPercent(r.cancel_rate_pct, 2)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono-num text-slate-500">
                      {formatNumber(r.avg_distance)}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
