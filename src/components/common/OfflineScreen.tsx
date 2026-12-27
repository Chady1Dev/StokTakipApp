import { RefreshCw, WifiOff } from 'lucide-react';

export function OfflineScreen({ onRetry }: { onRetry: () => void }) {
  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="offline-title"
      aria-describedby="offline-text"
      className="fixed inset-0 z-[100] bg-[#F4F6F9] dark:bg-[#0B0F17] text-slate-900 dark:text-slate-100 flex items-center justify-center px-4 py-8 pt-safe pb-safe"
    >
      <div className="w-full max-w-md rounded-3xl bg-white dark:bg-[#131A2A] border border-slate-200/90 dark:border-slate-800 shadow-lg p-6 text-center space-y-4">
        <span className="w-14 h-14 rounded-3xl bg-rose-100 dark:bg-rose-500/20 text-rose-600 dark:text-rose-300 flex items-center justify-center mx-auto">
          <WifiOff className="w-7 h-7" aria-hidden="true" />
        </span>
        <div className="space-y-1.5">
          <h1 id="offline-title" className="text-base font-extrabold">
            Bağlantı yok
          </h1>
          <p
            id="offline-text"
            className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed"
          >
            Stokların doğru kalması için uygulama internetsiz çalışmaz. Bağlantı gelince
            kendiliğinden açılır.
          </p>
        </div>
        <button
          type="button"
          autoFocus
          onClick={onRetry}
          className="w-full min-h-[46px] rounded-2xl bg-[#1428A0] dark:bg-[#2962FF] text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 active:scale-95 transition-transform"
        >
          <RefreshCw className="w-4 h-4" aria-hidden="true" />
          Tekrar Dene
        </button>
      </div>
    </div>
  );
}
