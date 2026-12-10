import { CheckCircle2, FileDown, FileSpreadsheet, Info } from 'lucide-react';

export default function InsightPage({ insights, loading, onExportPdf, onExportCsv, exporting }) {
  const findings = insights?.findings || [];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Temuan Analitik &amp; Rekomendasi</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            5 temuan berbasis angka yang diperbarui otomatis mengikuti filter aktif.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={exporting}
            onClick={() => onExportCsv('airlines')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white hover:bg-slate-50 border border-slate-300 text-xs font-semibold text-slate-700 transition cursor-pointer disabled:opacity-50"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
            <span>Ekspor CSV</span>
          </button>
          <button
            type="button"
            disabled={exporting}
            onClick={onExportPdf}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition cursor-pointer disabled:opacity-50"
          >
            <FileDown className="w-4 h-4" />
            <span>{exporting ? 'Menyiapkan...' : 'Ekspor Laporan PDF'}</span>
          </button>
        </div>
      </div>

      {/* Methodology Note */}
      <div className="rounded-xl bg-blue-50/70 border border-blue-100 px-4 py-3 flex items-start gap-2.5 text-xs sm:text-sm text-slate-700">
        <Info className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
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
            <div key={i} className="surface-card rounded-2xl p-6 h-32 animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="space-y-4">
          {findings.map((item, idx) => (
            <article key={item.id} className="surface-card rounded-2xl p-5 sm:p-6">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 mb-3">
                <div className="flex items-start gap-3">
                  <span className="shrink-0 w-8 h-8 rounded-lg bg-blue-50 text-blue-700 font-mono-num font-bold text-xs flex items-center justify-center mt-0.5">
                    0{idx + 1}
                  </span>
                  <div>
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      {item.category}
                    </div>
                    <h3 className="text-base font-bold text-slate-900 mt-0.5">{item.title}</h3>
                  </div>
                </div>
                <span className="shrink-0 px-3 py-1 rounded-lg bg-slate-100 text-slate-800 font-mono-num text-xs font-semibold self-start">
                  {item.metric_highlight}
                </span>
              </div>

              <p className="text-sm text-slate-600 leading-relaxed mb-4 sm:pl-11">{item.finding}</p>

              <div className="sm:ml-11 rounded-xl bg-slate-50 border border-slate-200/80 px-4 py-3 flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <div className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                  <strong className="text-slate-900">Rekomendasi: </strong>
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
