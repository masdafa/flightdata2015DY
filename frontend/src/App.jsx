import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Plane,
  Home,
  BarChart3,
  Microscope,
  Lightbulb,
  Cpu,
  ShieldCheck,
  LogOut,
  SlidersHorizontal,
  RotateCcw,
  FileDown,
  FileSpreadsheet,
  Menu,
  X,
  ChevronDown,
  ChevronUp,
  MoreHorizontal,
  Sparkles,
} from 'lucide-react';
import { api, formatCompact, getStoredToken, setStoredToken } from './api/client';
import LoginPage from './components/LoginPage';
import HomePage from './components/HomePage';
import KpiCards from './components/KpiCards';
import AirlineDelayChart from './components/AirlineDelayChart';
import AirportRankingChart from './components/AirportRankingChart';
import AirportMapChart from './components/AirportMapChart';
import HourlyRiskHeatmap from './components/HourlyRiskHeatmap';
import MonthlyTrendChart from './components/MonthlyTrendChart';
import DelayCauseBreakdown from './components/DelayCauseBreakdown';
import DelayDistributionChart from './components/DelayDistributionChart';
import RouteExplorerTable from './components/RouteExplorerTable';
import EdaPage from './components/EdaPage';
import InsightPage from './components/InsightPage';
import QueryOptimizerPanel from './components/QueryOptimizerPanel';
import AdminDataPage from './components/AdminDataPage';

const MONTHS = [
  { value: 'ALL', label: 'Semua Bulan (2015)' },
  { value: '1', label: 'Januari' },
  { value: '2', label: 'Februari' },
  { value: '3', label: 'Maret' },
  { value: '4', label: 'April' },
  { value: '5', label: 'Mei' },
  { value: '6', label: 'Juni' },
  { value: '7', label: 'Juli' },
  { value: '8', label: 'Agustus' },
  { value: '9', label: 'September' },
  { value: '10', label: 'Oktober' },
  { value: '11', label: 'November' },
  { value: '12', label: 'Desember' },
];

const DAYS = [
  { value: 'ALL', label: 'Semua Hari' },
  { value: '1', label: 'Senin' },
  { value: '2', label: 'Selasa' },
  { value: '3', label: 'Rabu' },
  { value: '4', label: 'Kamis' },
  { value: '5', label: 'Jumat' },
  { value: '6', label: 'Sabtu' },
  { value: '7', label: 'Minggu' },
];

const INITIAL_FILTERS = {
  month: 'ALL',
  day_of_week: 'ALL',
  airline: 'ALL',
  state: 'ALL',
  origin: 'ALL',
  destination: 'ALL',
  dep_hour: 'ALL',
};

const SELECT_CLS =
  'w-full min-h-[42px] sm:min-h-[38px] bg-slate-50/70 hover:bg-white border border-slate-300 text-slate-800 text-sm sm:text-xs font-medium rounded-xl px-3 py-2 focus:outline-none focus:bg-white focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition';

const NAV_ITEMS = [
  { id: 'home', label: 'Home', shortLabel: 'Home', desc: 'Ringkasan & identitas proyek', icon: Home, group: 'main' },
  { id: 'dashboard', label: 'Dashboard Utama', shortLabel: 'Dashboard', desc: 'KPI, grafik & peta interaktif', icon: BarChart3, group: 'main' },
  { id: 'eda', label: 'Menu EDA', shortLabel: 'EDA', desc: 'Statistik, outlier & korelasi', icon: Microscope, group: 'main' },
  { id: 'insight', label: 'Menu Insight', shortLabel: 'Insight', desc: '5 temuan & rekomendasi', icon: Lightbulb, group: 'main' },
  { id: 'optimizer', label: 'Optimasi Query', shortLabel: 'Optimasi', desc: 'Benchmark DuckDB OLAP', icon: Cpu, group: 'system' },
  { id: 'admin', label: 'Admin Data', shortLabel: 'Admin', desc: 'Upload CSV & pusat unduh', icon: ShieldCheck, group: 'system' },
];

function getInitials(name = '') {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'FP';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export default function App() {
  const [user, setUser] = useState(null);
  const [authChecking, setAuthChecking] = useState(true);

  const [activeMenu, setActiveMenu] = useState('home');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
  const [dataVersion, setDataVersion] = useState(0);

  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const [airportRole, setAirportRole] = useState('origin');
  const [minAirportFlights, setMinAirportFlights] = useState(5000);
  const [routeSortBy, setRouteSortBy] = useState('delay_rate_pct');

  const [meta, setMeta] = useState(null);
  const [summary, setSummary] = useState(null);
  const [airlines, setAirlines] = useState(null);
  const [airports, setAirports] = useState(null);
  const [hourlyRisk, setHourlyRisk] = useState(null);
  const [monthlyTrends, setMonthlyTrends] = useState(null);
  const [delayCauses, setDelayCauses] = useState(null);
  const [distribution, setDistribution] = useState(null);
  const [routes, setRoutes] = useState(null);
  const [eda, setEda] = useState(null);
  const [insights, setInsights] = useState(null);

  const [loading, setLoading] = useState(false);
  const [edaLoading, setEdaLoading] = useState(false);
  const [insightLoading, setInsightLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState(null);
  const [totalQueryMs, setTotalQueryMs] = useState(null);

  useEffect(() => {
    const token = getStoredToken();
    if (!token) {
      setAuthChecking(false);
      return;
    }
    api
      .getMe()
      .then((res) => setUser(res.user))
      .catch(() => {
        setStoredToken('');
        setUser(null);
      })
      .finally(() => setAuthChecking(false));
  }, []);

  useEffect(() => {
    if (!mobileNavOpen) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setMobileNavOpen(false);
    };
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [mobileNavOpen]);

  const handleLogout = useCallback(async () => {
    try {
      await api.logout();
    } catch {
      // ignore
    }
    setStoredToken('');
    setUser(null);
    setActiveMenu('home');
    setMobileNavOpen(false);
  }, []);

  const updateFilter = useCallback((key, value) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
  }, []);

  const resetFilters = useCallback(() => {
    setFilters(INITIAL_FILTERS);
  }, []);

  const activeFilterCount = useMemo(
    () => Object.values(filters).filter((v) => v !== 'ALL').length,
    [filters],
  );

  const advancedActiveCount = useMemo(
    () => [filters.day_of_week, filters.dep_hour, filters.destination].filter((v) => v !== 'ALL').length,
    [filters],
  );

  const activeFilterChips = useMemo(() => {
    const chips = [];
    if (filters.month !== 'ALL') {
      const m = MONTHS.find((item) => item.value === filters.month);
      chips.push({ key: 'month', label: `Bulan: ${m?.label || filters.month}` });
    }
    if (filters.airline !== 'ALL') {
      const a = (meta?.airlines || []).find((item) => item.iata_code === filters.airline);
      chips.push({
        key: 'airline',
        label: `Maskapai: ${filters.airline}${a ? ` (${a.airline.split(' ')[0]})` : ''}`,
      });
    }
    if (filters.state !== 'ALL') {
      chips.push({ key: 'state', label: `Wilayah: ${filters.state}` });
    }
    if (filters.origin !== 'ALL') {
      chips.push({ key: 'origin', label: `Asal: ${filters.origin}` });
    }
    if (filters.destination !== 'ALL') {
      chips.push({ key: 'destination', label: `Tujuan: ${filters.destination}` });
    }
    if (filters.day_of_week !== 'ALL') {
      const d = DAYS.find((item) => item.value === filters.day_of_week);
      chips.push({ key: 'day_of_week', label: `Hari: ${d?.label || filters.day_of_week}` });
    }
    if (filters.dep_hour !== 'ALL') {
      chips.push({ key: 'dep_hour', label: `Jam: ${String(filters.dep_hour).padStart(2, '0')}:00` });
    }
    return chips;
  }, [filters, meta]);

  useEffect(() => {
    if (!user) return;
    const controller = new AbortController();
    api
      .getMeta(controller.signal)
      .then(setMeta)
      .catch((err) => {
        if (err.name !== 'AbortError') setError(err.message);
      });
    return () => controller.abort();
  }, [user, dataVersion]);

  useEffect(() => {
    if (!user) return;
    const controller = new AbortController();
    setLoading(true);
    setError(null);

    const airportParams = {
      ...filters,
      role: airportRole,
      min_flights: minAirportFlights,
    };
    const routeParams = {
      ...filters,
      sort_by: routeSortBy,
      limit: 50,
    };

    Promise.all([
      api.getSummary(filters, controller.signal),
      api.getAirlines(filters, controller.signal),
      api.getAirports(airportParams, controller.signal),
      api.getHourlyRisk(filters, controller.signal),
      api.getMonthlyTrends(filters, controller.signal),
      api.getDelayCauses(filters, controller.signal),
      api.getRoutes(routeParams, controller.signal),
      api.getDistribution(filters, controller.signal),
    ])
      .then(([sumRes, airRes, aptRes, hrRes, monRes, causeRes, routeRes, distRes]) => {
        setSummary(sumRes);
        setAirlines(airRes);
        setAirports(aptRes);
        setHourlyRisk(hrRes);
        setMonthlyTrends(monRes);
        setDelayCauses(causeRes);
        setRoutes(routeRes);
        setDistribution(distRes);
        const maxMs = Math.max(
          sumRes?.meta?.query_ms || 0,
          airRes?.meta?.query_ms || 0,
          aptRes?.meta?.query_ms || 0,
          hrRes?.meta?.query_ms || 0,
          monRes?.meta?.query_ms || 0,
          causeRes?.meta?.query_ms || 0,
          routeRes?.meta?.query_ms || 0,
        );
        setTotalQueryMs(Number(maxMs.toFixed(1)));
      })
      .catch((err) => {
        if (err.name !== 'AbortError') {
          setError(err.message || 'Gagal memuat data dari server Django.');
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [user, filters, airportRole, minAirportFlights, routeSortBy, dataVersion]);

  useEffect(() => {
    if (!user || activeMenu !== 'eda') return;
    const controller = new AbortController();
    setEdaLoading(true);
    api
      .getEda(filters, controller.signal)
      .then(setEda)
      .catch((err) => {
        if (err.name !== 'AbortError') setError(err.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setEdaLoading(false);
      });
    return () => controller.abort();
  }, [user, activeMenu, filters, dataVersion]);

  useEffect(() => {
    if (!user || activeMenu !== 'insight') return;
    const controller = new AbortController();
    setInsightLoading(true);
    api
      .getInsights(filters, controller.signal)
      .then(setInsights)
      .catch((err) => {
        if (err.name !== 'AbortError') setError(err.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setInsightLoading(false);
      });
    return () => controller.abort();
  }, [user, activeMenu, filters, dataVersion]);

  const handleExportCsv = useCallback(
    async (dataset = 'airlines') => {
      setExporting(true);
      try {
        await api.exportCsv(dataset, filters);
      } catch (err) {
        setError(err.message);
      } finally {
        setExporting(false);
      }
    },
    [filters],
  );

  const handleExportPdf = useCallback(async () => {
    setExporting(true);
    try {
      await api.exportPdf(filters);
    } catch (err) {
      setError(err.message);
    } finally {
      setExporting(false);
    }
  }, [filters]);

  const handleAirportSelect = useCallback(
    (iataCode) => {
      if (airportRole === 'origin') updateFilter('origin', iataCode);
      else updateFilter('destination', iataCode);
    },
    [airportRole, updateFilter],
  );

  const selectedAirportCode = airportRole === 'origin' ? filters.origin : filters.destination;

  if (authChecking) {
    return (
      <div className="min-h-screen bg-[#f4f7fb] flex flex-col items-center justify-center gap-3 text-slate-600 text-sm px-4">
        <div className="w-11 h-11 rounded-2xl bg-blue-600 text-white flex items-center justify-center shadow-sm animate-pulse">
          <Plane className="w-5 h-5 -rotate-45" />
        </div>
        <span className="font-medium">Memuat FlightPulse 2015...</span>
      </div>
    );
  }

  if (!user) {
    return <LoginPage onLoginSuccess={(u) => setUser(u)} />;
  }

  const mainNavItems = NAV_ITEMS.filter((i) => i.group === 'main');
  const systemNavItems = NAV_ITEMS.filter((i) => i.group === 'system');
  const activeNav = NAV_ITEMS.find((n) => n.id === activeMenu) || NAV_ITEMS[0];
  const isSystemMenuActive = systemNavItems.some((item) => item.id === activeMenu);
  const showFilterBar = ['dashboard', 'eda', 'insight', 'optimizer'].includes(activeMenu);

  const navigate = (menuId) => {
    setActiveMenu(menuId);
    setMobileNavOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen flex bg-[#f4f7fb] text-slate-900 overflow-x-clip">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 border-r border-slate-200/90 bg-white sticky top-0 h-screen">
        <div className="px-5 py-5 border-b border-slate-100">
          <button
            type="button"
            onClick={() => navigate('home')}
            className="w-full flex items-center gap-3 text-left cursor-pointer group"
          >
            <div className="w-10 h-10 rounded-xl bg-blue-600 group-hover:bg-blue-700 flex items-center justify-center shrink-0 shadow-xs transition">
              <Plane className="w-4 h-4 text-white -rotate-45" />
            </div>
            <div className="min-w-0">
              <div className="text-[15px] font-bold text-slate-900 tracking-tight truncate">
                FlightPulse 2015
              </div>
              <div className="text-xs text-slate-500 truncate">Skenario 31 • U.S. DOT</div>
            </div>
          </button>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-5 overflow-y-auto" aria-label="Menu utama">
          <div>
            <div className="px-3 mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Analitik
            </div>
            <div className="space-y-1">
              {mainNavItems.map((item) => {
                const Icon = item.icon;
                const active = activeMenu === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigate(item.id)}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-[13.5px] transition cursor-pointer ${
                      active
                        ? 'bg-blue-50 text-blue-700 font-semibold border border-blue-100/90 shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80 font-medium border border-transparent'
                    }`}
                  >
                    <Icon className={`w-[18px] h-[18px] shrink-0 ${active ? 'text-blue-600' : 'text-slate-400'}`} />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="px-3 mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Sistem &amp; Data
            </div>
            <div className="space-y-1">
              {systemNavItems.map((item) => {
                const Icon = item.icon;
                const active = activeMenu === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigate(item.id)}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-[13.5px] transition cursor-pointer ${
                      active
                        ? 'bg-blue-50 text-blue-700 font-semibold border border-blue-100/90 shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80 font-medium border border-transparent'
                    }`}
                  >
                    <Icon className={`w-[18px] h-[18px] shrink-0 ${active ? 'text-blue-600' : 'text-slate-400'}`} />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </nav>

        {/* User Profile Footer */}
        <div className="p-4 border-t border-slate-100 bg-slate-50/60 space-y-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-slate-900 text-white text-xs font-bold flex items-center justify-center shrink-0">
              {getInitials(user.full_name)}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-[13px] font-semibold text-slate-900 truncate">{user.full_name}</div>
              <div className="text-xs text-slate-500 flex items-center gap-1.5 mt-0.5">
                <span className="font-mono-num truncate">@{user.username}</span>
                <span>•</span>
                <span
                  className={`font-semibold ${
                    user.is_admin ? 'text-emerald-600' : 'text-blue-600'
                  }`}
                >
                  {user.is_admin ? 'Admin' : 'Mahasiswa'}
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-white hover:bg-rose-50 border border-slate-200 hover:border-rose-200 text-slate-700 hover:text-rose-700 text-xs font-semibold transition cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Keluar Akun</span>
          </button>
        </div>
      </aside>

      {/* Mobile Slide-Over Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex" role="dialog" aria-modal="true" aria-label="Menu navigasi">
          <div
            className="fixed inset-0 bg-slate-900/45 backdrop-blur-[2px]"
            onClick={() => setMobileNavOpen(false)}
          />
          <div className="relative w-72 max-w-[85vw] bg-white border-r border-slate-200 flex flex-col justify-between z-10 shadow-xl">
            <div className="flex flex-col min-h-0 flex-1">
              <div className="px-4 py-4 border-b border-slate-100 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-blue-600 flex items-center justify-center shrink-0">
                    <Plane className="w-4 h-4 text-white -rotate-45" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-slate-900 truncate">FlightPulse 2015</div>
                    <div className="text-[11px] text-slate-500 truncate">Skenario 31 • U.S. DOT</div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileNavOpen(false)}
                  aria-label="Tutup menu"
                  className="p-2 rounded-xl text-slate-500 hover:text-slate-800 hover:bg-slate-100"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-3 overflow-y-auto space-y-4">
                <div>
                  <div className="px-3 mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Semua Menu
                  </div>
                  <div className="space-y-1">
                    {NAV_ITEMS.map((item) => {
                      const Icon = item.icon;
                      const active = activeMenu === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => navigate(item.id)}
                          className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left transition ${
                            active
                              ? 'bg-blue-50 text-blue-700 border border-blue-100'
                              : 'text-slate-700 hover:bg-slate-100 border border-transparent'
                          }`}
                        >
                          <Icon className={`w-[18px] h-[18px] shrink-0 ${active ? 'text-blue-600' : 'text-slate-400'}`} />
                          <div className="min-w-0">
                            <div className="text-sm font-semibold leading-tight truncate">{item.label}</div>
                            <div className="text-[11px] text-slate-500 truncate mt-0.5">{item.desc}</div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            <div className="p-4 border-t border-slate-100 bg-slate-50/70 space-y-3 safe-bottom">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-slate-900 text-white text-xs font-bold flex items-center justify-center shrink-0">
                  {getInitials(user.full_name)}
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-900 truncate">{user.full_name}</div>
                  <div className="text-[11px] text-slate-500">
                    @{user.username} • {user.is_admin ? 'Admin' : 'Mahasiswa'}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold transition"
              >
                <LogOut className="w-4 h-4" />
                <span>Keluar ({user.username})</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Sticky Header */}
        <header className="sticky top-0 z-30 border-b border-slate-200/90 bg-white/95 backdrop-blur-md px-4 sm:px-6 lg:px-8 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Buka menu navigasi"
              className="lg:hidden w-10 h-10 inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="text-[15px] sm:text-lg font-bold text-slate-900 tracking-tight truncate">
                  {activeNav.label}
                </h1>
                {loading && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 text-[11px] font-medium shrink-0">
                    <span className="w-1.5 h-1.5 rounded-full bg-blue-600 animate-ping" />
                    <span className="hidden sm:inline">Memuat</span>
                  </span>
                )}
              </div>
              <p className="text-[11px] sm:text-xs text-slate-500 truncate mt-0.5">
                <span className="sm:hidden">
                  Dafa N.Y. • {meta?.tables?.flights_fact_rows ? `${formatCompact(meta.tables.flights_fact_rows)} data` : '5,82 jt data'}
                </span>
                <span className="hidden sm:inline">
                  Dafa Naufal Yunidar (14022300026) • Visualisasi Data
                  {totalQueryMs !== null && (
                    <span className="text-slate-400">
                      {' '}• {meta?.tables?.flights_fact_rows ? `${formatCompact(meta.tables.flights_fact_rows)} baris` : '5,82 jt baris'} ({totalQueryMs} ms)
                    </span>
                  )}
                </span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              disabled={exporting}
              onClick={() => handleExportCsv('airlines')}
              title="Ekspor ringkasan ke CSV"
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-300 text-xs font-semibold text-slate-700 transition cursor-pointer disabled:opacity-50"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-600 shrink-0" />
              <span className="sm:hidden">CSV</span>
              <span className="hidden sm:inline">Ekspor CSV</span>
            </button>

            <button
              type="button"
              disabled={exporting}
              onClick={handleExportPdf}
              title="Ekspor laporan PDF"
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-xs font-semibold text-white transition cursor-pointer disabled:opacity-50 shadow-2xs"
            >
              <FileDown className="w-4 h-4 shrink-0" />
              <span className="sm:hidden">PDF</span>
              <span className="hidden sm:inline">Ekspor PDF</span>
            </button>
          </div>
        </header>

        <main className="flex-1 max-w-[1400px] w-full mx-auto px-4 sm:px-6 lg:px-8 pt-4 sm:pt-6 pb-24 lg:pb-10 space-y-6 sm:space-y-8">
          {/* Structured & Mobile-Friendly Filter Bar */}
          {showFilterBar && (
            <section className="surface-card rounded-2xl p-4 sm:p-5">
              {/* Filter Bar Header */}
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                    <SlidersHorizontal className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-slate-900">Filter Data</span>
                      {activeFilterCount > 0 && (
                        <span className="px-2 py-0.5 rounded-full bg-blue-600 text-white text-[11px] font-semibold font-mono-num">
                          {activeFilterCount} aktif
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 hidden sm:block">
                      Semua grafik, tabel, dan temuan menyesuaikan filter secara langsung
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {activeFilterCount > 0 && (
                    <button
                      type="button"
                      onClick={resetFilters}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Reset Semua</span>
                      <span className="sm:hidden">Reset</span>
                    </button>
                  )}

                  {/* Desktop Advanced Toggle */}
                  <button
                    type="button"
                    onClick={() => setShowAdvancedFilters((v) => !v)}
                    className="hidden md:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-700 transition cursor-pointer"
                  >
                    <span>
                      Filter Lanjutan{advancedActiveCount > 0 ? ` (${advancedActiveCount})` : ''}
                    </span>
                    {showAdvancedFilters ? (
                      <ChevronUp className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" />
                    )}
                  </button>

                  {/* Mobile Expand/Collapse Toggle */}
                  <button
                    type="button"
                    onClick={() => setMobileFilterOpen((v) => !v)}
                    className="md:hidden inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200/80 text-xs font-semibold text-slate-800 transition"
                  >
                    <span>{mobileFilterOpen ? 'Tutup' : 'Atur Filter'}</span>
                    {mobileFilterOpen ? (
                      <ChevronUp className="w-4 h-4" />
                    ) : (
                      <ChevronDown className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              {/* Active Filter Chips (always visible when filters active) */}
              {activeFilterChips.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 mt-3 pt-3 border-t border-slate-100">
                  {activeFilterChips.map((chip) => (
                    <button
                      key={chip.key}
                      type="button"
                      onClick={() => updateFilter(chip.key, 'ALL')}
                      className="inline-flex items-center gap-1.5 pl-2.5 pr-2 py-1 rounded-full bg-blue-50 hover:bg-blue-100 border border-blue-200/80 text-xs font-medium text-blue-800 transition cursor-pointer"
                    >
                      <span>{chip.label}</span>
                      <X className="w-3.5 h-3.5 text-blue-600" />
                    </button>
                  ))}
                </div>
              )}

              {/* Filter Inputs Grid (Always shown on md+, collapsible on mobile) */}
              <div className={`${mobileFilterOpen ? 'block' : 'hidden'} md:block mt-3.5 pt-3.5 border-t border-slate-100 space-y-3`}>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Bulan (2015)
                    </label>
                    <select
                      value={filters.month}
                      onChange={(e) => updateFilter('month', e.target.value)}
                      className={SELECT_CLS}
                    >
                      {MONTHS.map((m) => (
                        <option key={m.value} value={m.value}>
                          {m.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Maskapai
                    </label>
                    <select
                      value={filters.airline}
                      onChange={(e) => updateFilter('airline', e.target.value)}
                      className={SELECT_CLS}
                    >
                      <option value="ALL">Semua Maskapai (14)</option>
                      {(meta?.airlines || []).map((a) => (
                        <option key={a.iata_code} value={a.iata_code}>
                          {a.iata_code} — {a.airline}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Wilayah (State)
                    </label>
                    <select
                      value={filters.state}
                      onChange={(e) => updateFilter('state', e.target.value)}
                      className={SELECT_CLS}
                    >
                      <option value="ALL">Semua Wilayah (State)</option>
                      {(meta?.states || []).map((s) => (
                        <option key={s.code} value={s.code}>
                          {s.code} ({s.airport_count} bandara)
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Bandara Asal
                    </label>
                    <select
                      value={filters.origin}
                      onChange={(e) => updateFilter('origin', e.target.value)}
                      className={SELECT_CLS}
                    >
                      <option value="ALL">Semua Bandara Asal</option>
                      {(meta?.airports || []).map((a) => (
                        <option key={a.iata_code} value={a.iata_code}>
                          {a.iata_code} — {a.city} ({a.state})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Mobile Advanced Filter Trigger */}
                <div className="md:hidden">
                  <button
                    type="button"
                    onClick={() => setShowAdvancedFilters((v) => !v)}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-700"
                  >
                    <span>
                      {showAdvancedFilters ? 'Sembunyikan' : 'Tampilkan'} Filter Lanjutan
                      {advancedActiveCount > 0 ? ` (${advancedActiveCount})` : ''}
                    </span>
                    {showAdvancedFilters ? (
                      <ChevronUp className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>

                {showAdvancedFilters && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3 border-t border-slate-100">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Hari dalam Minggu
                      </label>
                      <select
                        value={filters.day_of_week}
                        onChange={(e) => updateFilter('day_of_week', e.target.value)}
                        className={SELECT_CLS}
                      >
                        {DAYS.map((d) => (
                          <option key={d.value} value={d.value}>
                            {d.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Jam Keberangkatan
                      </label>
                      <select
                        value={filters.dep_hour}
                        onChange={(e) => updateFilter('dep_hour', e.target.value)}
                        className={SELECT_CLS}
                      >
                        <option value="ALL">Semua Jam (00–23)</option>
                        {Array.from({ length: 24 }, (_, h) => (
                          <option key={h} value={String(h)}>
                            Jam {String(h).padStart(2, '0')}:00
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Bandara Tujuan
                      </label>
                      <select
                        value={filters.destination}
                        onChange={(e) => updateFilter('destination', e.target.value)}
                        className={SELECT_CLS}
                      >
                        <option value="ALL">Semua Bandara Tujuan</option>
                        {(meta?.airports || []).map((a) => (
                          <option key={a.iata_code} value={a.iata_code}>
                            {a.iata_code} — {a.city} ({a.state})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}
              </div>
            </section>
          )}

          {error && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs sm:text-sm text-rose-800 leading-relaxed">
              <strong className="font-semibold">Peringatan:</strong> {error}
            </div>
          )}

          {activeMenu === 'home' && (
            <HomePage user={user} meta={meta} summary={summary} onNavigate={navigate} />
          )}

          {activeMenu === 'dashboard' && (
            <div className="space-y-6 sm:space-y-8">
              {summary?.insight_text && (
                <div className="rounded-2xl bg-blue-50/80 border border-blue-200/70 px-4 sm:px-5 py-3.5 flex items-start gap-3 text-[13px] sm:text-sm text-slate-700 leading-relaxed">
                  <Sparkles className="w-4 h-4 text-blue-600 shrink-0 mt-1" />
                  <div>
                    <span className="font-bold text-blue-900">Ringkasan Cepat: </span>
                    {summary.insight_text}
                  </div>
                </div>
              )}

              <KpiCards summary={summary} loading={loading} />

              <HourlyRiskHeatmap
                data={hourlyRisk}
                loading={loading}
                selectedHour={filters.dep_hour}
                onSelectHour={(hr) => updateFilter('dep_hour', hr)}
              />

              <section className="grid grid-cols-1 xl:grid-cols-2 gap-6 sm:gap-8">
                <AirlineDelayChart
                  data={airlines}
                  loading={loading}
                  selectedAirline={filters.airline}
                  onSelectAirline={(code) => updateFilter('airline', code)}
                />
                <AirportRankingChart
                  data={airports}
                  loading={loading}
                  role={airportRole}
                  onRoleChange={setAirportRole}
                  minFlights={minAirportFlights}
                  onMinFlightsChange={setMinAirportFlights}
                  selectedAirport={selectedAirportCode}
                  onSelectAirport={handleAirportSelect}
                />
              </section>

              <section className="grid grid-cols-1 xl:grid-cols-12 gap-6 sm:gap-8">
                <div className="xl:col-span-7">
                  <AirportMapChart
                    data={airports}
                    loading={loading}
                    role={airportRole}
                    selectedAirport={selectedAirportCode}
                    onSelectAirport={handleAirportSelect}
                  />
                </div>
                <div className="xl:col-span-5">
                  <DelayCauseBreakdown data={delayCauses} loading={loading} />
                </div>
              </section>

              <section className="grid grid-cols-1 xl:grid-cols-12 gap-6 sm:gap-8">
                <div className="xl:col-span-12">
                  <DelayDistributionChart data={distribution} loading={loading} />
                </div>
                <div className="xl:col-span-12">
                  <MonthlyTrendChart
                    data={monthlyTrends}
                    loading={loading}
                    selectedMonth={filters.month}
                    onSelectMonth={(m) => updateFilter('month', m)}
                  />
                </div>
              </section>

              <RouteExplorerTable
                data={routes}
                loading={loading}
                sortBy={routeSortBy}
                onSortByChange={setRouteSortBy}
                onSelectRoute={(originCode) => updateFilter('origin', originCode)}
              />
            </div>
          )}

          {activeMenu === 'eda' && <EdaPage eda={eda} loading={edaLoading} />}

          {activeMenu === 'insight' && (
            <InsightPage
              insights={insights}
              loading={insightLoading}
              onExportPdf={handleExportPdf}
              onExportCsv={handleExportCsv}
              exporting={exporting}
            />
          )}

          {activeMenu === 'optimizer' && <QueryOptimizerPanel meta={meta} filters={filters} />}

          {activeMenu === 'admin' && (
            <AdminDataPage
              user={user}
              onDataChanged={() => setDataVersion((v) => v + 1)}
              onExportPdf={handleExportPdf}
              onSwitchToAdminLogin={handleLogout}
            />
          )}
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Navigasi bawah"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 shadow-[0_-4px_16px_rgba(15,23,42,0.06)] safe-bottom"
      >
        <div className="grid grid-cols-5 h-15 max-w-lg mx-auto px-1">
          {mainNavItems.map((item) => {
            const Icon = item.icon;
            const active = activeMenu === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate(item.id)}
                className={`flex flex-col items-center justify-center gap-0.5 rounded-xl transition ${
                  active ? 'text-blue-600' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <span
                  className={`px-3 py-1 rounded-full transition ${
                    active ? 'bg-blue-50' : ''
                  }`}
                >
                  <Icon className="w-[18px] h-[18px]" />
                </span>
                <span className={`text-[10.5px] leading-none ${active ? 'font-bold' : 'font-medium'}`}>
                  {item.shortLabel}
                </span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setMobileNavOpen(true)}
            className={`flex flex-col items-center justify-center gap-0.5 rounded-xl transition ${
              isSystemMenuActive ? 'text-blue-600' : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <span
              className={`relative px-3 py-1 rounded-full transition ${
                isSystemMenuActive ? 'bg-blue-50' : ''
              }`}
            >
              <MoreHorizontal className="w-[18px] h-[18px]" />
              {isSystemMenuActive && (
                <span className="absolute top-1 right-2.5 w-1.5 h-1.5 rounded-full bg-blue-600" />
              )}
            </span>
            <span className={`text-[10.5px] leading-none ${isSystemMenuActive ? 'font-bold' : 'font-medium'}`}>
              Lainnya
            </span>
          </button>
        </div>
      </nav>
    </div>
  );
}
