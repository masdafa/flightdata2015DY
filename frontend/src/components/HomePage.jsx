import {
  BarChart3,
  Microscope,
  Lightbulb,
  UploadCloud,
  ArrowRight,
  Cpu,
  Target,
} from 'lucide-react';
import { formatNumber } from '../api/client';

const ANALYTICAL_QUESTIONS = [
  {
    no: '01',
    question: 'Maskapai dan bandara mana yang paling sering mengalami keterlambatan ≥ 15 menit?',
    visual: 'Grafik Batang Maskapai, Top 15 Bandara (Asal/Tujuan), & Peta Wilayah AS',
  },
  {
    no: '02',
    question: 'Pada jam keberangkatan dan hari apa risiko keterlambatan penerbangan paling tinggi?',
    visual: 'Kurva Risiko 24 Jam & Heatmap 24 Jam × 7 Hari',
  },
  {
    no: '03',
    question: 'Bagaimana pola tren musiman keterlambatan dan pembatalan sepanjang tahun 2015?',
    visual: 'Grafik Garis & Batang Tren Bulanan (Jan–Des 2015)',
  },
  {
    no: '04',
    question: 'Bagaimana distribusi durasi keterlambatan, outlier, dan korelasi antar variabel operasional?',
    visual: 'Histogram, Boxplot per Maskapai, Tabel IQR Outlier, & Matriks Korelasi (Menu EDA)',
  },
  {
    no: '05',
    question: 'Komponen operasional apa yang dominan dan rute mana yang paling rawan terlambat?',
    visual: 'Komposisi Penyebab DOT, Alasan Pembatalan, & Tabel Eksplorasi Rute',
  },
];

export default function HomePage({ user, meta, summary, onNavigate }) {
  const tables = meta?.tables || {};
  const kpi = summary?.kpis || {};

  const shortcuts = [
    {
      id: 'dashboard',
      title: 'Dashboard Utama',
      desc: 'KPI utama, filter interaktif, 6 jenis grafik visualisasi, dan ekspor CSV/PDF.',
      icon: BarChart3,
    },
    {
      id: 'eda',
      title: 'Menu EDA',
      desc: 'Statistik deskriptif, analisis outlier IQR, histogram/boxplot, dan matriks korelasi.',
      icon: Microscope,
    },
    {
      id: 'insight',
      title: 'Menu Insight',
      desc: '5 temuan berbasis angka dan rekomendasi aksi dengan bahasa korelasional.',
      icon: Lightbulb,
    },
    {
      id: user?.is_admin ? 'admin' : 'optimizer',
      title: user?.is_admin ? 'Admin Data' : 'Optimasi Query',
      desc: user?.is_admin
        ? 'Upload CSV dengan pembersihan Pandas, unduh dataset, dan manajemen OLAP.'
        : 'Benchmark 5,82 juta baris: Raw Scan vs Sorted Fact vs OLAP Cube DuckDB.',
      icon: user?.is_admin ? UploadCloud : Cpu,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Clean Executive Hero + Student Identity */}
      <section className="surface-card rounded-2xl p-6 sm:p-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-7 space-y-4">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-100 px-3 py-1 rounded-full">
              <span>Skenario No. 31</span>
              <span className="text-blue-300">•</span>
              <span>U.S. DOT Flight Delays 2015</span>
            </div>

            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight leading-tight">
              Dashboard Keterlambatan &amp; Pembatalan Penerbangan
            </h1>

            <p className="text-sm text-slate-600 leading-relaxed max-w-2xl">
              Sistem analitik visual berskala besar yang mengolah{' '}
              <strong className="text-slate-900 font-mono-num">
                {formatNumber(tables.flights_fact_rows || 5819079)}
              </strong>{' '}
              catatan penerbangan komersial domestik Amerika Serikat tahun 2015 menggunakan{' '}
              <strong className="text-slate-900">Django + DuckDB OLAP + Pandas</strong>.
            </p>

            <div className="flex flex-wrap gap-3 pt-1">
              <button
                type="button"
                onClick={() => onNavigate('dashboard')}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs transition cursor-pointer"
              >
                <span>Buka Dashboard Utama</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('eda')}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 font-semibold text-xs transition cursor-pointer"
              >
                <span>Buka Menu EDA</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('insight')}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 font-semibold text-xs transition cursor-pointer"
              >
                <span>Lihat Menu Insight</span>
              </button>
            </div>
          </div>

          {/* Student Profile Card */}
          <div className="lg:col-span-5 rounded-xl bg-slate-50 border border-slate-200 p-5">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 pb-3 mb-3 border-b border-slate-200">
              Identitas Mahasiswa
            </div>
            <dl className="space-y-3 text-sm">
              <div className="flex items-baseline justify-between gap-4">
                <dt className="text-xs text-slate-500">Nama</dt>
                <dd className="font-bold text-slate-900 text-right">Dafa Naufal Yunidar</dd>
              </div>
              <div className="flex items-baseline justify-between gap-4">
                <dt className="text-xs text-slate-500">NIM</dt>
                <dd className="font-mono-num font-bold text-blue-700 text-right">14022300026</dd>
              </div>
              <div className="flex items-baseline justify-between gap-4">
                <dt className="text-xs text-slate-500">Mata Kuliah</dt>
                <dd className="font-semibold text-slate-800 text-right">Visualisasi Data</dd>
              </div>
              <div className="flex items-baseline justify-between gap-4">
                <dt className="text-xs text-slate-500">Dataset</dt>
                <dd className="text-xs font-medium text-slate-600 text-right">
                  Kaggle 2015 Flight Delays (U.S. DOT)
                </dd>
              </div>
            </dl>
          </div>
        </div>
      </section>

      {/* Dataset Snapshot Row */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Total Baris Dataset', value: formatNumber(kpi.total_flights || tables.flights_fact_rows), note: 'Penerbangan domestik AS 2015' },
          { label: 'Maskapai & Bandara', value: `${meta?.airlines?.length || 14} / ${meta?.airports?.length || 322}`, note: 'Maskapai resmi & bandara IATA' },
          { label: 'Kompresi OLAP Cube', value: tables.compression_ratio ? `${tables.compression_ratio}×` : '252,7×', note: 'Agregasi cepat DuckDB backend' },
          { label: 'Tingkat Keterlambatan', value: kpi.delay_rate_pct ? `${kpi.delay_rate_pct.toFixed(2)}%` : '18,61%', note: 'Standar DOT Arrival Delay ≥ 15 mnt' },
        ].map((stat) => (
          <div key={stat.label} className="surface-card rounded-xl p-4 sm:p-5">
            <div className="text-xs font-medium text-slate-500">{stat.label}</div>
            <div className="text-2xl font-bold text-slate-900 font-mono-num mt-1">{stat.value}</div>
            <div className="text-[11px] text-slate-500 mt-1">{stat.note}</div>
          </div>
        ))}
      </section>

      {/* CRISP-DM Stage 1: Business Objective & Analytical Questions */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-5 surface-card rounded-2xl p-6 space-y-4">
          <div className="flex items-center gap-2.5">
            <Target className="w-5 h-5 text-blue-600" />
            <div>
              <h2 className="text-base font-bold text-slate-900">Tujuan Bisnis (CRISP-DM Tahap 1)</h2>
              <p className="text-xs text-slate-500">Landasan analitik penyusunan dashboard</p>
            </div>
          </div>
          <p className="text-sm text-slate-600 leading-relaxed">
            Memberikan visibilitas menyeluruh bagi pengelola maskapai, otoritas bandara, dan perencana perjalanan
            terhadap pola keterlambatan serta pembatalan penerbangan tahun 2015 pada skala 5,82 juta baris, untuk
            mendukung penjadwalan keberangkatan yang lebih andal, alokasi kru cadangan, serta mitigasi kepadatan pada
            jam dan bandara berisiko tinggi.
          </p>
        </div>

        <div className="xl:col-span-7 surface-card rounded-2xl p-6">
          <div className="mb-4">
            <h2 className="text-base font-bold text-slate-900">5 Pertanyaan Analitik Utama</h2>
            <p className="text-xs text-slate-500">Seluruh pertanyaan dijawab secara interaktif melalui visualisasi dashboard</p>
          </div>
          <div className="divide-y divide-slate-100">
            {ANALYTICAL_QUESTIONS.map((item) => (
              <div key={item.no} className="py-3 first:pt-0 last:pb-0 flex items-start gap-3.5">
                <span className="text-xs font-mono-num font-bold text-blue-600 bg-blue-50 px-2 py-1 rounded-md shrink-0 mt-0.5">
                  {item.no}
                </span>
                <div>
                  <div className="text-sm font-semibold text-slate-900">{item.question}</div>
                  <div className="text-xs text-slate-500 mt-0.5">{item.visual}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Clean Menu Navigation Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {shortcuts.map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.id}
              type="button"
              onClick={() => onNavigate(card.id)}
              className="surface-card rounded-2xl p-5 text-left transition hover:border-blue-300 hover:shadow-md cursor-pointer flex flex-col justify-between gap-4 group"
            >
              <div>
                <div className="w-9 h-9 rounded-xl bg-slate-100 group-hover:bg-blue-50 text-slate-600 group-hover:text-blue-600 flex items-center justify-center mb-3 transition">
                  <Icon className="w-4 h-4" />
                </div>
                <h3 className="text-sm font-bold text-slate-900">{card.title}</h3>
                <p className="text-xs text-slate-500 mt-1 leading-relaxed">{card.desc}</p>
              </div>
              <div className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600">
                <span>Buka</span>
                <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
              </div>
            </button>
          );
        })}
      </section>
    </div>
  );
}
