import { CheckCircle2, FileDown, FileSpreadsheet, Info } from 'lucide-react';

export default function InsightPage({ insights, loading, onExportPdf, onExportCsv, exporting }) {
  const findings = insights?.findings || [];

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-lg sm:text-xl font-bold text-slate-900">
            Temuan Analitik &amp; Rekomendasi
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 mt-0.5 leading-relaxed">
            5 temuan berbasis angka yang diperbarui otomatis mengikuti filter aktif.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:flex items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={exporting}
            onClick={() => onExportCsv('airlines')}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 sm:py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-300 text-xs font-semibold text-slate-700 transition cursor-pointer disabled:opacity-50"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>Ekspor CSV</span>
          </button>
          <button
            type="button"
            disabled={exporting}
            onClick={onExportPdf}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 sm:py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition cursor-pointer disabled:opacity-50 shadow-2xs"
          >
            <FileDown className="w-4 h-4 shrink-0" />
            <span>{exporting ? 'Menyiapkan...' : 'Laporan PDF'}</span>
          </button>
        </div>
      </div>

      {/* Methodology Note */}
      <div className="rounded-2xl bg-blue-50/80 border border-blue-200/70 px-4 sm:px-5 py-3.5 flex items-start gap-3 text-[13px] sm:text-sm text-slate-700 leading-relaxed">
        <Info className="w-4 h-4 text-blue-600 shrink-0 mt-1" />
        <div>
          <strong className="text-blue-900">Catatan Metodologi (Korelasi ≠ Kausalitas): </strong>
          {insights?.methodology_note ||
            'Seluruh temuan dirumuskan dengan bahasa korelasional ("berhubungan / berkorelasi / berasosiasi"), bukan klaim sebab-akibat langsung.'}
        </div>
      </div>

      {/* Findings List */}
      {loading ? (
        <div className="space-y-4">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="surface-card rounded-2xl p-6 h-36 animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="space-y-4">
          {findings.map((item, idx) => (
            <article key={item.id} className="surface-card rounded-2xl p-4 sm:p-6">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 mb-3">
                <div className="flex items-start gap-3 min-w-0">
                  <span className="shrink-0 w-9 h-9 rounded-xl bg-blue-50 border border-blue-100 text-blue-700 font-mono-num font-bold text-xs flex items-center justify-center mt-0.5">
                    0{idx + 1}
                  </span>
                  <div className="min-w-0">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-blue-600">
                      {item.category}
                    </div>
                    <h3 className="text-[15px] sm:text-base font-bold text-slate-900 mt-0.5 leading-snug">
                      {item.title}
                    </h3>
                  </div>
                </div>
                <span className="shrink-0 px-3 py-1 rounded-full bg-slate-100 border border-slate-200 text-slate-800 font-mono-num text-xs font-bold self-start">
                  {item.metric_highlight}
                </span>
              </div>

              <p className="text-sm sm:text-[15px] text-slate-700 leading-relaxed mb-4 sm:pl-12">
                {item.finding}
              </p>

              <div className="sm:ml-12 rounded-xl bg-emerald-50/70 border border-emerald-200/80 px-4 py-3 flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-1" />
                <div className="text-[13px] sm:text-sm text-slate-800 leading-relaxed">
                  <strong className="text-emerald-900">Rekomendasi: </strong>
                  {item.recommendation}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
