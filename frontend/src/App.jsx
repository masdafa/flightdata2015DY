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
  'bg-white border border-slate-300 text-slate-700 text-xs font-medium rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition';

export default function App() {
  const [user, setUser] = useState(null);
  const [authChecking, setAuthChecking] = useState(true);

  const [activeMenu, setActiveMenu] = useState('home');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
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
      <div className="min-h-screen bg-slate-50 flex items-center justify-center text-slate-500 text-sm">
        Memuat aplikasi...
      </div>
    );
  }

  if (!user) {
    return <LoginPage onLoginSuccess={(u) => setUser(u)} />;
  }

  const navItems = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'dashboard', label: 'Dashboard Utama', icon: BarChart3 },
    { id: 'eda', label: 'Menu EDA', icon: Microscope },
    { id: 'insight', label: 'Menu Insight', icon: Lightbulb },
    { id: 'optimizer', label: 'Optimasi Query', icon: Cpu },
    { id: 'admin', label: 'Admin Data', icon: ShieldCheck },
  ];

  const showFilterBar = ['dashboard', 'eda', 'insight', 'optimizer'].includes(activeMenu);

  const navigate = (menuId) => {
    setActiveMenu(menuId);
    setMobileNavOpen(false);
  };

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {/* Clean Minimalist Light Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-60 lg:shrink-0 border-r border-slate-200 bg-white sticky top-0 h-screen">
        <div className="px-5 py-5 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-600 flex items-center justify-center shrink-0">
              <Plane className="w-4 h-4 text-white -rotate-45" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-bold text-slate-900 tracking-tight truncate">FlightPulse 2015</div>
              <div className="text-[11px] text-slate-500 truncate">Skenario 31 • U.S. DOT</div>
            </div>
          </div>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeMenu === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-[13px] transition cursor-pointer ${
                  active
                    ? 'bg-blue-50 text-blue-700 font-semibold'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80 font-medium'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-blue-600' : 'text-slate-400'}`} />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* User Footer */}
        <div className="p-4 border-t border-slate-100 space-y-3">
          <div className="px-2">
            <div className="text-xs font-semibold text-slate-900 truncate">{user.full_name}</div>
            <div className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-1.5">
              <span className="font-mono-num">@{user.username}</span>
              <span>•</span>
              <span className={user.is_admin ? 'text-emerald-600 font-medium' : 'text-blue-600 font-medium'}>
                {user.is_admin ? 'Admin' : 'Mahasiswa'}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-white hover:bg-rose-50 border border-slate-200 hover:border-rose-200 text-slate-600 hover:text-rose-600 text-xs font-semibold transition cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Logout</span>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs" onClick={() => setMobileNavOpen(false)} />
          <div className="relative w-64 max-w-[82vw] bg-white border-r border-slate-200 p-4 flex flex-col justify-between z-10">
            <div>
              <div className="flex items-center justify-between pb-4 border-b border-slate-100">
                <span className="font-bold text-slate-900">FlightPulse 2015</span>
                <button
                  type="button"
                  onClick={() => setMobileNavOpen(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="mt-4 space-y-1">
                {navItems.map((item) => {
                  const Icon = item.icon;
                  const active = activeMenu === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => navigate(item.id)}
                      className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold ${
                        active ? 'bg-blue-50 text-blue-700' : 'text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="w-full inline-flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl border border-rose-200 bg-rose-50 text-rose-700 text-xs font-semibold"
            >
              <LogOut className="w-4 h-4" />
              <span>Logout ({user.username})</span>
            </button>
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Clean Minimal Top Header */}
        <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur-md px-5 sm:px-8 py-3.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-slate-200 text-slate-600"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <h1 className="text-base font-bold text-slate-900 truncate">
                {navItems.find((n) => n.id === activeMenu)?.label || 'Home'}
              </h1>
              <p className="text-xs text-slate-500 truncate">
                Dafa Naufal Yunidar (14022300026) • Visualisasi Data
                {totalQueryMs !== null && (
                  <span className="hidden md:inline text-slate-400">
                    {' '}• {meta?.tables?.flights_fact_rows ? `${formatCompact(meta.tables.flights_fact_rows)} baris` : '5,82 jt baris'} ({totalQueryMs} ms)
                  </span>
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={exporting}
              onClick={() => handleExportCsv('airlines')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-slate-50 border border-slate-300 text-xs font-semibold text-slate-700 transition cursor-pointer disabled:opacity-50"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
              <span className="hidden sm:inline">Ekspor CSV</span>
            </button>

            <button
              type="button"
              disabled={exporting}
              onClick={handleExportPdf}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-xs font-semibold text-white transition cursor-pointer disabled:opacity-50"
            >
              <FileDown className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Ekspor PDF</span>
            </button>
          </div>
        </header>

        <main className="flex-1 max-w-[1380px] w-full mx-auto px-5 sm:px-8 py-6 space-y-6">
          {/* Calm, Uncluttered Filter Bar */}
          {showFilterBar && (
            <section className="surface-card rounded-2xl p-3.5 sm:px-4">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 mr-1">
                  <SlidersHorizontal className="w-3.5 h-3.5 text-slate-400" />
                  Filter
                </span>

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

                <select
                  value={filters.airline}
                  onChange={(e) => updateFilter('airline', e.target.value)}
                  className={`${SELECT_CLS} max-w-[190px]`}
                >
                  <option value="ALL">Semua Maskapai (14)</option>
                  {(meta?.airlines || []).map((a) => (
                    <option key={a.iata_code} value={a.iata_code}>
                      {a.iata_code} — {a.airline}
                    </option>
                  ))}
                </select>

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

                <select
                  value={filters.origin}
                  onChange={(e) => updateFilter('origin', e.target.value)}
                  className={`${SELECT_CLS} max-w-[190px]`}
                >
                  <option value="ALL">Semua Bandara Asal</option>
                  {(meta?.airports || []).map((a) => (
                    <option key={a.iata_code} value={a.iata_code}>
                      {a.iata_code} — {a.city} ({a.state})
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={() => setShowAdvancedFilters((v) => !v)}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-xs font-medium text-slate-600 transition cursor-pointer"
                >
                  <span>Lanjutan{advancedActiveCount > 0 ? ` (${advancedActiveCount})` : ''}</span>
                  {showAdvancedFilters ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                </button>

                {activeFilterCount > 0 && (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg text-xs font-semibold text-rose-600 hover:bg-rose-50 transition cursor-pointer ml-auto"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Reset ({activeFilterCount})
                  </button>
                )}
              </div>

              {showAdvancedFilters && (
                <div className="flex flex-wrap items-center gap-2.5 mt-3 pt-3 border-t border-slate-100">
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

                  <select
                    value={filters.destination}
                    onChange={(e) => updateFilter('destination', e.target.value)}
                    className={`${SELECT_CLS} max-w-[200px]`}
                  >
                    <option value="ALL">Semua Bandara Tujuan</option>
                    {(meta?.airports || []).map((a) => (
                      <option key={a.iata_code} value={a.iata_code}>
                        {a.iata_code} — {a.city} ({a.state})
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </section>
          )}

          {error && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs sm:text-sm text-rose-700">
              <strong>Peringatan:</strong> {error}
            </div>
          )}

          {activeMenu === 'home' && (
            <HomePage user={user} meta={meta} summary={summary} onNavigate={navigate} />
          )}

          {activeMenu === 'dashboard' && (
            <div className="space-y-6">
              {summary?.insight_text && (
                <div className="rounded-xl bg-blue-50/70 border border-blue-100 px-5 py-3.5 text-xs sm:text-sm text-slate-700 leading-relaxed">
                  <span className="font-semibold text-blue-800">Ringkasan: </span>
                  {summary.insight_text}
                </div>
              )}

              <KpiCards summary={summary} loading={loading} />

              <HourlyRiskHeatmap
                data={hourlyRisk}
                loading={loading}
                selectedHour={filters.dep_hour}
                onSelectHour={(hr) => updateFilter('dep_hour', hr)}
              />

              <section className="grid grid-cols-1 xl:grid-cols-2 gap-6">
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

              <section className="grid grid-cols-1 xl:grid-cols-12 gap-6">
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

              <section className="grid grid-cols-1 xl:grid-cols-12 gap-6">
                <div className="xl:col-span-6">
                  <DelayDistributionChart data={distribution} loading={loading} />
                </div>
                <div className="xl:col-span-6">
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
    </div>
  );
}
