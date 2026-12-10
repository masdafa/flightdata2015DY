import { useState } from 'react';
import { Plane, Lock, User, ShieldCheck, GraduationCap, ArrowRight } from 'lucide-react';
import { api, setStoredToken } from '../api/client';

export default function LoginPage({ onLoginSuccess }) {
  const [username, setUsername] = useState('dafa');
  const [password, setPassword] = useState('dafa123');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      const res = await api.login(username.trim(), password);
      setStoredToken(res.token);
      onLoginSuccess(res.user);
    } catch (err) {
      setError(err.message || 'Login gagal. Periksa kembali username dan password.');
    } finally {
      setSubmitting(false);
    }
  };

  const quickFill = (u, p) => {
    setUsername(u);
    setPassword(p);
    setError('');
  };

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-4xl bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden grid grid-cols-1 lg:grid-cols-12">
        {/* Left Identity Panel */}
        <div className="lg:col-span-6 bg-slate-900 text-white p-8 sm:p-10 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-3 mb-8">
              <div className="w-10 h-10 rounded-xl bg-blue-600 flex items-center justify-center">
                <Plane className="w-5 h-5 text-white -rotate-45" />
              </div>
              <div>
                <h1 className="text-lg font-bold tracking-tight text-white">FlightPulse 2015</h1>
                <p className="text-xs text-slate-400">U.S. DOT Flight Delays Analytics</p>
              </div>
            </div>

            <p className="text-xs font-semibold uppercase tracking-wider text-blue-400 mb-2">
              Tugas Project MK Analitik &amp; Visualisasi Data
            </p>
            <h2 className="text-2xl font-bold leading-snug text-white mb-3">
              Dashboard Keterlambatan Penerbangan (Skenario No. 31)
            </h2>
            <p className="text-sm text-slate-300 leading-relaxed">
              Analisis interaktif terhadap 5,82 juta data penerbangan domestik AS tahun 2015 dengan
              Django, DuckDB OLAP, dan pipeline pembersihan Pandas.
            </p>
          </div>

          <div className="mt-10 pt-6 border-t border-slate-800 space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-slate-400">Nama Mahasiswa</span>
              <span className="font-semibold text-white">Dafa Naufal Yunidar</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">NIM</span>
              <span className="font-mono-num font-semibold text-blue-300">14022300026</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Mata Kuliah</span>
              <span className="font-medium text-slate-200">Visualisasi Data</span>
            </div>
          </div>
        </div>

        {/* Right Login Form */}
        <div className="lg:col-span-6 p-8 sm:p-10 flex flex-col justify-center bg-white">
          <div className="mb-6">
            <h3 className="text-xl font-bold text-slate-900">Masuk ke Aplikasi</h3>
            <p className="text-xs text-slate-500 mt-1">
              Pilih peran cepat di bawah atau masukkan kredensial akun Anda.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 mb-6">
            <button
              type="button"
              onClick={() => quickFill('dafa', 'dafa123')}
              className={`rounded-xl p-3 text-left border transition cursor-pointer ${
                username === 'dafa'
                  ? 'bg-blue-50 border-blue-500 text-blue-950'
                  : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-slate-300'
              }`}
            >
              <div className="flex items-center gap-2 text-xs font-semibold">
                <GraduationCap className="w-4 h-4 text-blue-600" />
                <span>Mahasiswa</span>
              </div>
              <div className="text-[11px] font-mono-num text-slate-500 mt-1">dafa / dafa123</div>
            </button>

            <button
              type="button"
              onClick={() => quickFill('admin', 'admin123')}
              className={`rounded-xl p-3 text-left border transition cursor-pointer ${
                username === 'admin'
                  ? 'bg-blue-50 border-blue-500 text-blue-950'
                  : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-slate-300'
              }`}
            >
              <div className="flex items-center gap-2 text-xs font-semibold">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                <span>Admin Data</span>
              </div>
              <div className="text-[11px] font-mono-num text-slate-500 mt-1">admin / admin123</div>
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">Username</label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="dafa atau admin"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white border border-slate-300 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">Password</label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Masukkan password"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white border border-slate-300 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                />
              </div>
            </div>

            {error && (
              <div className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs text-rose-700">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-semibold text-sm transition cursor-pointer"
            >
              <span>{submitting ? 'Memverifikasi...' : 'Masuk'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <p className="mt-5 text-[11px] text-slate-500 text-center">
            Akun <strong className="text-slate-700">Admin</strong> membuka menu pengelolaan Upload CSV (Pandas) &amp;
            Unduh Dataset.
          </p>
        </div>
      </div>
    </div>
  );
}
