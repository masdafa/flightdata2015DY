import { useState } from 'react';
import { ArrowRight, ChevronDown, ChevronUp, Search } from 'lucide-react';
import { formatMinutes, formatNumber, formatPercent } from '../api/client';

function getDelayBadgeClass(delayRatePct) {
  if (delayRatePct >= 25) return 'bg-rose-50 text-rose-700 border-rose-200';
  if (delayRatePct >= 18) return 'bg-amber-50 text-amber-700 border-amber-200';
  return 'bg-emerald-50 text-emerald-700 border-emerald-200';
}

export default function RouteExplorerTable({ data, loading, sortBy, onSortByChange, onSelectRoute }) {
  const [search, setSearch] = useState('');
  const [expanded, setExpanded] = useState(false);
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

  const visibleRows = expanded ? filtered.slice(0, 35) : filtered.slice(0, 12);

  return (
    <div className="surface-card rounded-2xl p-4 sm:p-5 lg:p-6 flex flex-col">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 mb-4">
        <div>
          <h2 className="text-[15px] sm:text-base font-bold text-slate-900">
            Eksplorasi Rute Penerbangan (Origin → Destination)
          </h2>
          <p className="text-xs sm:text-[13px] text-slate-600 mt-0.5">
            Tap/klik rute untuk memfilter bandara asal • Menampilkan {visibleRows.length} dari {filtered.length} rute
          </p>
        </div>

        <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari kode IATA atau kota..."
              className="w-full sm:w-56 pl-9 pr-3 py-2 text-sm sm:text-xs rounded-xl bg-slate-50/70 focus:bg-white border border-slate-300 text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition"
            />
          </div>
          <select
            value={sortBy}
            onChange={(e) => onSortByChange(e.target.value)}
            aria-label="Urutkan rute"
            className="w-full sm:w-auto min-h-[38px] bg-white border border-slate-300 text-slate-800 text-sm sm:text-xs font-medium rounded-xl px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
          >
            <option value="delay_rate_pct">Urut: Persentase Delay Tertinggi</option>
            <option value="total_flights">Urut: Rute Terpadat</option>
            <option value="avg_arrival_delay">Urut: Rata-rata Delay Tertinggi</option>
            <option value="cancel_rate_pct">Urut: Pembatalan Tertinggi</option>
          </select>
        </div>
      </div>

      {/* Mobile Card List (Zero Horizontal Scroll!) */}
      <div className="md:hidden space-y-2.5">
        {loading ? (
          Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="rounded-xl border border-slate-200 p-3.5 space-y-2.5 animate-pulse">
              <div className="h-4 w-32 bg-slate-100 rounded" />
              <div className="h-3 w-48 bg-slate-100 rounded" />
              <div className="grid grid-cols-3 gap-2 pt-1">
                <div className="h-8 bg-slate-100 rounded-lg" />
                <div className="h-8 bg-slate-100 rounded-lg" />
                <div className="h-8 bg-slate-100 rounded-lg" />
              </div>
            </div>
          ))
        ) : visibleRows.length === 0 ? (
          <div className="py-8 text-center text-sm text-slate-500">
            Tidak ada rute yang cocok dengan filter saat ini.
          </div>
        ) : (
          visibleRows.map((r) => (
            <button
              key={`${r.origin_airport}-${r.dest_airport}`}
              type="button"
              onClick={() => onSelectRoute && onSelectRoute(r.origin_airport)}
              className="w-full text-left rounded-xl border border-slate-200 bg-slate-50/50 hover:bg-blue-50/40 hover:border-blue-200 p-3.5 transition space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="inline-flex items-center gap-1.5 font-mono-num text-sm font-bold text-slate-900">
                  <span className="text-blue-700">{r.origin_airport}</span>
                  <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                  <span>{r.dest_airport}</span>
                </div>
                <span
                  className={`inline-block px-2.5 py-0.5 rounded-full border font-mono-num text-xs font-bold ${getDelayBadgeClass(
                    r.delay_rate_pct,
                  )}`}
                >
                  {formatPercent(r.delay_rate_pct, 1)} delay
                </span>
              </div>

              <div className="text-xs text-slate-600 truncate">
                {r.origin_city || r.origin_airport} → {r.dest_city || r.dest_airport}
              </div>

              <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-200/70 text-[11px]">
                <div>
                  <div className="text-slate-500">Total Flight</div>
                  <div className="font-mono-num font-semibold text-slate-800 mt-0.5">
                    {formatNumber(r.total_flights)}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Avg Delay</div>
                  <div className="font-mono-num font-semibold text-slate-800 mt-0.5">
                    {formatMinutes(r.avg_arrival_delay, 1)}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Batal • Jarak</div>
                  <div className="font-mono-num font-semibold text-rose-600 mt-0.5">
                    {formatPercent(r.cancel_rate_pct, 1)}{' '}
                    <span className="text-slate-400 font-normal">• {formatNumber(r.avg_distance)}m</span>
                  </div>
                </div>
              </div>
            </button>
          ))
        )}
      </div>

      {/* Desktop Table */}
      <div className="hidden md:block overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-bold uppercase tracking-wider text-slate-500">
              <th className="py-3 px-3.5 rounded-tl-xl">Rute</th>
              <th className="py-3 px-3.5">Kota Asal → Tujuan</th>
              <th className="py-3 px-3.5 text-right">Total Flight</th>
              <th className="py-3 px-3.5 text-right">Terlambat ≥15 mnt</th>
              <th className="py-3 px-3.5 text-right">Avg Delay</th>
              <th className="py-3 px-3.5 text-right">Batal</th>
              <th className="py-3 px-3.5 text-right rounded-tr-xl">Jarak (mil)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-[13px]">
            {loading ? (
              Array.from({ length: 5 }).map((_, i) => (
                <tr key={i}>
                  <td colSpan={7} className="py-3.5 px-3.5">
                    <div className="h-4 bg-slate-100 rounded animate-pulse" />
                  </td>
                </tr>
              ))
            ) : visibleRows.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-8 text-center text-slate-500">
                  Tidak ada rute yang cocok dengan filter saat ini.
                </td>
              </tr>
            ) : (
              visibleRows.map((r) => (
                <tr
                  key={`${r.origin_airport}-${r.dest_airport}`}
                  onClick={() => onSelectRoute && onSelectRoute(r.origin_airport)}
                  className="hover:bg-blue-50/40 transition cursor-pointer"
                >
                  <td className="py-3 px-3.5 font-mono-num font-bold text-slate-900 whitespace-nowrap">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="text-blue-700">{r.origin_airport}</span>
                      <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                      <span>{r.dest_airport}</span>
                    </span>
                  </td>
                  <td className="py-3 px-3.5 text-slate-700 max-w-[280px] truncate">
                    {r.origin_city || r.origin_airport} → {r.dest_city || r.dest_airport}
                  </td>
                  <td className="py-3 px-3.5 text-right font-mono-num text-slate-700">
                    {formatNumber(r.total_flights)}
                  </td>
                  <td className="py-3 px-3.5 text-right font-mono-num">
                    <span
                      className={`inline-block px-2.5 py-0.5 rounded-full border text-xs font-semibold ${getDelayBadgeClass(
                        r.delay_rate_pct,
                      )}`}
                    >
                      {formatPercent(r.delay_rate_pct, 1)}
                    </span>
                  </td>
                  <td className="py-3 px-3.5 text-right font-mono-num text-slate-700">
                    {formatMinutes(r.avg_arrival_delay, 1)}
                  </td>
                  <td className="py-3 px-3.5 text-right font-mono-num text-rose-600 font-medium">
                    {formatPercent(r.cancel_rate_pct, 2)}
                  </td>
                  <td className="py-3 px-3.5 text-right font-mono-num text-slate-600">
                    {formatNumber(r.avg_distance)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {filtered.length > 12 && (
        <div className="mt-4 pt-3 border-t border-slate-100 flex justify-center">
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-700 transition cursor-pointer"
          >
            {expanded ? (
              <>
                <ChevronUp className="w-3.5 h-3.5" />
                <span>Tampilkan Lebih Ringkas</span>
              </>
            ) : (
              <>
                <ChevronDown className="w-3.5 h-3.5" />
                <span>Tampilkan Lebih Banyak ({Math.min(filtered.length, 35)} rute)</span>
              </>
            )}
          </button>
        </div>
      )}
    </div>
  );
}
