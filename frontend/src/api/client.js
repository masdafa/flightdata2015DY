const API_BASE = '/api';
const TOKEN_KEY = 'flightpulse_auth_token';
let memoryToken = '';

export function getStoredToken() {
  if (memoryToken) return memoryToken;
  try {
    const val = localStorage.getItem(TOKEN_KEY) || '';
    memoryToken = val;
    return val;
  } catch {
    return memoryToken;
  }
}

export function setStoredToken(token) {
  memoryToken = token || '';
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    // fallback safely to memoryToken inside strict cross-origin iframes
  }
}

function buildQuery(params = {}) {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '' && v !== 'ALL') {
      qs.set(k, String(v));
    }
  });
  const str = qs.toString();
  return str ? `?${str}` : '';
}

function authHeaders(extra = {}) {
  const token = getStoredToken();
  return token ? { Authorization: `Token ${token}`, ...extra } : { ...extra };
}

async function fetchJson(path, params = {}, signal) {
  const url = `${API_BASE}${path}${buildQuery(params)}`;
  const res = await fetch(url, {
    signal,
    headers: authHeaders(),
    credentials: 'include',
  });
  if (!res.ok) {
    let detail = res.statusText;
    try {
      const parsed = await res.json();
      detail = parsed.error || parsed.detail || detail;
    } catch {
      const text = await res.text().catch(() => '');
      if (text) detail = text;
    }
    throw new Error(detail || `HTTP ${res.status}`);
  }
  return res.json();
}

async function postJson(path, body = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    credentials: 'include',
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || data.detail || `HTTP ${res.status}`);
  }
  return data;
}

async function downloadBinary(path, params = {}, fallbackName = 'export.bin') {
  const url = `${API_BASE}${path}${buildQuery(params)}`;
  const res = await fetch(url, {
    headers: authHeaders(),
    credentials: 'include',
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || `Gagal mengunduh (HTTP ${res.status})`);
  }
  const blob = await res.blob();
  const disp = res.headers.get('Content-Disposition') || '';
  const match = disp.match(/filename="?([^"]+)"?/i);
  const filename = match ? match[1] : fallbackName;

  const objectUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = objectUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(objectUrl);
  return filename;
}

export const api = {
  // Auth
  login: (username, password) => postJson('/auth/login', { username, password }),
  logout: () => postJson('/auth/logout', {}),
  getMe: () => fetchJson('/auth/me'),

  // Analytics
  getMeta: (signal) => fetchJson('/meta', {}, signal),
  getSummary: (filters, signal) => fetchJson('/summary', filters, signal),
  getAirlines: (filters, signal) => fetchJson('/airlines', filters, signal),
  getAirports: (filters, signal) => fetchJson('/airports', filters, signal),
  getHourlyRisk: (filters, signal) => fetchJson('/hourly-risk', filters, signal),
  getMonthlyTrends: (filters, signal) => fetchJson('/monthly-trends', filters, signal),
  getDelayCauses: (filters, signal) => fetchJson('/delay-causes', filters, signal),
  getRoutes: (filters, signal) => fetchJson('/routes', filters, signal),
  getDistribution: (filters, signal) => fetchJson('/distribution', filters, signal),
  getEda: (filters, signal) => fetchJson('/eda', filters, signal),
  getInsights: (filters, signal) => fetchJson('/insights', filters, signal),
  getQueryBenchmark: (params, signal) => fetchJson('/benchmark', params, signal),

  // Export
  exportCsv: (dataset, filters = {}, limit = 10000) =>
    downloadBinary('/export/csv', { ...filters, dataset, limit }, `flightpulse_${dataset}.csv`),
  exportPdf: (filters = {}) =>
    downloadBinary('/export/pdf', filters, 'FlightPulse_2015_Laporan_Dafa.pdf'),

  // Admin Data Management
  adminUploadCsv: async (file, mode = 'preview') => {
    const form = new FormData();
    form.append('file', file);
    form.append('mode', mode);
    const res = await fetch(`${API_BASE}/admin/upload-csv`, {
      method: 'POST',
      headers: authHeaders(),
      credentials: 'include',
      body: form,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `Upload gagal (HTTP ${res.status})`);
    return data;
  },
  adminDemoClean: (sampleSize = 10000) => postJson('/admin/demo-clean', { sample_size: sampleSize }),
  adminRebuildOlap: () => postJson('/admin/rebuild-olap', {}),
  adminGetLogs: () => fetchJson('/admin/logs'),
  adminDownloadRaw: (filename) =>
    downloadBinary('/admin/download-raw', { file: filename }, filename),
};

export function formatNumber(n) {
  if (n === null || n === undefined || Number.isNaN(n)) return '—';
  return new Intl.NumberFormat('id-ID').format(Math.round(n));
}

export function formatCompact(n) {
  if (n === null || n === undefined || Number.isNaN(n)) return '—';
  if (Math.abs(n) >= 1_000_000) return `${(n / 1_000_000).toFixed(2)} jt`;
  if (Math.abs(n) >= 1_000) return `${(n / 1_000).toFixed(1)} rb`;
  return String(Math.round(n));
}

export function formatPercent(n, digits = 1) {
  if (n === null || n === undefined || Number.isNaN(n)) return '—';
  return `${Number(n).toFixed(digits)}%`;
}

export function formatMinutes(n, digits = 1) {
  if (n === null || n === undefined || Number.isNaN(n)) return '—';
  return `${Number(n).toFixed(digits)} mnt`;
}
