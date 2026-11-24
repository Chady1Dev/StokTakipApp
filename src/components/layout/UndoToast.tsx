import { useEffect, useState } from 'react';
import { RotateCcw, X } from 'lucide-react';
import { useInventory } from '../../store/InventoryContext';

const UNDO_DURATION_MS = 5000;

export function UndoToast() {
  const { undoEntry, undoLastAction, dismissUndo } = useInventory();
  const [progress, setProgress] = useState(100);

  useEffect(() => {
    if (!undoEntry) {
      setProgress(100);
      return;
    }

    setProgress(100);
    const startTime = Date.now();

    const intervalId = window.setInterval(() => {
      const elapsed = Date.now() - startTime;
      const remaining = Math.max(0, 100 - (elapsed / UNDO_DURATION_MS) * 100);
      setProgress(remaining);
    }, 50);

    const timeoutId = window.setTimeout(() => {
      dismissUndo();
    }, UNDO_DURATION_MS);

    return () => {
      window.clearInterval(intervalId);
      window.clearTimeout(timeoutId);
    };
  }, [undoEntry, dismissUndo]);

  if (!undoEntry) {
    return null;
  }

  return (
    <div className="fixed bottom-24 inset-x-0 z-40 px-3.5 pointer-events-none animate-sheet-up">
      <div className="max-w-md mx-auto pointer-events-auto rounded-2xl bg-slate-900 dark:bg-[#1B2438] text-white shadow-xl shadow-slate-950/30 border border-slate-700/80 overflow-hidden">
        <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wide">
              Son İşlem
            </p>
            <p className="text-xs font-bold text-white truncate">{undoEntry.label}</p>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => void undoLastAction()}
              className="min-h-[42px] px-3 rounded-xl bg-[#2962FF] hover:bg-blue-500 text-white text-xs font-bold flex items-center gap-1.5 active:scale-95 transition-transform"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Geri Al</span>
            </button>
            <button
              type="button"
              onClick={dismissUndo}
              aria-label="Bildirimi kapat"
              className="min-w-[42px] min-h-[42px] rounded-xl text-slate-400 hover:text-white flex items-center justify-center active:scale-95 transition-transform"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="h-1 w-full bg-slate-800">
          <div
            className="h-full bg-[#3B82F6] transition-[width] duration-75 ease-linear"
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>
    </div>
  );
}
