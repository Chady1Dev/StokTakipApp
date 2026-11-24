import { AlertTriangle, Smartphone, X } from 'lucide-react';

export interface ImeiWarningBannerProps {
  imei: string;
  message?: string;
  onAttachToNextSale: (imei: string) => void;
  onDismiss: () => void;
}

export function ImeiWarningBanner({
  imei,
  message,
  onAttachToNextSale,
  onDismiss,
}: ImeiWarningBannerProps) {
  return (
    <div
      role="alert"
      className="w-full rounded-2xl border border-amber-400/60 bg-amber-950/92 p-3.5 text-amber-50 shadow-2xl backdrop-blur-md animate-sheet-up"
    >
      <div className="flex items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/20 text-amber-300 ring-1 ring-amber-400/40">
          <AlertTriangle className="h-5 w-5" />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-amber-200">
                IMEI barkodu okutuldu (15 hane)
              </h3>
              <p className="mt-0.5 text-xs leading-relaxed text-amber-100/90">
                Kutudaki 8806... ile başlayan 13 haneli EAN barkodunu okutun.
              </p>
              {message && (
                <p className="mt-1 text-[11px] leading-snug text-amber-200/80">
                  {message}
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={onDismiss}
              aria-label="IMEI uyarısını kapat"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-amber-200/80 transition hover:bg-amber-400/20 hover:text-white active:scale-95"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-amber-900/70 px-2.5 py-1 font-mono text-xs font-semibold text-amber-200 ring-1 ring-amber-400/30 tabular-nums">
              <Smartphone className="h-3.5 w-3.5 text-amber-300" />
              {imei}
            </span>

            <button
              type="button"
              onClick={() => onAttachToNextSale(imei)}
              className="min-h-[40px] flex-1 sm:flex-none rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-bold text-slate-950 shadow-sm transition hover:bg-amber-400 active:scale-[0.98]"
            >
              Sonraki Satışa IMEI Notu Ekle
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
