import { useMemo, useState } from 'react';
import {
  Check,
  ClipboardPaste,
  Copy,
  FileText,
  MessageCircle,
  Send,
  Tag,
} from 'lucide-react';
import { useInventory } from '../../store/InventoryContext';
import {
  formatDailySalesReport,
  formatWhatsAppStockReport,
} from '../../utils/reportFormatter';
import { NoteImportSheet } from './NoteImportSheet';

export interface ReportsViewProps {
  onOpenPriceTracker?: () => void;
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback aşağıda
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.readOnly = true;
    textarea.setAttribute('aria-hidden', 'true');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function ReportsView({ onOpenPriceTracker }: ReportsViewProps) {
  const { variants, movements } = useInventory();
  const [copiedTarget, setCopiedTarget] = useState<'stock' | 'sales' | null>(null);
  const [isNoteImportOpen, setIsNoteImportOpen] = useState(false);
  const [includePricesInReport, setIncludePricesInReport] = useState(false);

  const stockReport = useMemo(
    () => formatWhatsAppStockReport(variants, undefined, { includePrices: includePricesInReport }),
    [variants, includePricesInReport]
  );
  const salesReport = useMemo(() => formatDailySalesReport(movements), [movements]);

  const handleCopy = async (target: 'stock' | 'sales', text: string) => {
    const ok = await copyTextToClipboard(text);
    if (ok) {
      setCopiedTarget(target);
      window.setTimeout(() => {
        setCopiedTarget((curr) => (curr === target ? null : curr));
      }, 2000);
    }
  };

  return (
    <div className="space-y-3.5">
      {/* Notlardan Toplu İçe Aktar Kartı */}
      <section className="rounded-3xl bg-gradient-to-br from-[#1428A0] to-[#2962FF] dark:from-[#1D3599] dark:to-[#1E40AF] text-white p-4 shadow-md shadow-[#1428A0]/20">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wider text-blue-100">
              Hızlı Stok Aktarımı
            </p>
            <h2 className="mt-0.5 text-base font-extrabold">
              Notlardan Toplu İçe Aktar
            </h2>
            <p className="mt-1 text-xs text-blue-100/90 leading-relaxed">
              Google Keep veya WhatsApp stok notunuzu yapıştırın; sistem model, GB, renk ve adetleri otomatik ayrıştırsın.
            </p>
          </div>
          <div className="w-10 h-10 rounded-2xl bg-white/15 flex items-center justify-center shrink-0">
            <ClipboardPaste className="w-5 h-5" />
          </div>
        </div>

        <div className="mt-3.5 grid grid-cols-1 gap-2">
          <button
            type="button"
            onClick={() => setIsNoteImportOpen(true)}
            className="w-full min-h-[44px] rounded-2xl bg-white text-[#1428A0] text-xs font-extrabold flex items-center justify-center gap-2 shadow-sm active:scale-[0.99] transition-transform"
          >
            <ClipboardPaste className="w-4 h-4" />
            <span>Google Keep / Not Yapıştır</span>
          </button>

          {onOpenPriceTracker && (
            <button
              type="button"
              onClick={onOpenPriceTracker}
              className="w-full min-h-[42px] rounded-2xl bg-white/15 hover:bg-white/20 text-white text-xs font-extrabold flex items-center justify-center gap-2 border border-white/25 active:scale-[0.99] transition-transform"
            >
              <Tag className="w-4 h-4" />
              <span>Teknosa Fiyat Listesi Güncelle</span>
            </button>
          )}
        </div>
      </section>

      {/* WhatsApp Güncel Stok Listesi */}
      <section className="rounded-3xl bg-white dark:bg-[#131A2A] border border-slate-200/80 dark:border-slate-800 p-4 shadow-[0_2px_10px_-3px_rgba(15,23,42,0.06)] space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-9 h-9 rounded-2xl bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
              <MessageCircle className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h2 className="text-sm font-extrabold text-slate-900 dark:text-slate-50 truncate">
                WhatsApp Güncel Stok Listesi
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Anlık mağaza stok özeti
              </p>
            </div>
          </div>

          <button
            type="button"
            aria-pressed={includePricesInReport}
            onClick={() => setIncludePricesInReport((prev) => !prev)}
            className={`min-h-[34px] px-2.5 rounded-xl text-[11px] font-extrabold shrink-0 border transition-colors ${
              includePricesInReport
                ? 'bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-500/20 dark:text-emerald-300 dark:border-emerald-500/40'
                : 'bg-slate-50 text-slate-600 border-slate-200 dark:bg-[#1B2438] dark:text-slate-300 dark:border-slate-700'
            }`}
          >
            {includePricesInReport ? 'Fiyatlar Dahil' : 'Fiyat Ekle'}
          </button>
        </div>

        <pre className="max-h-56 overflow-y-auto rounded-2xl bg-slate-50 dark:bg-[#0B0F1A] border border-slate-200/80 dark:border-slate-800 p-3 font-mono text-[11px] leading-relaxed text-slate-700 dark:text-slate-200 whitespace-pre-wrap break-words">
          {stockReport}
        </pre>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => void handleCopy('stock', stockReport)}
            className="min-h-[44px] px-3 rounded-2xl bg-slate-100 dark:bg-[#1B2438] text-slate-800 dark:text-slate-100 text-xs font-extrabold flex items-center justify-center gap-1.5 active:scale-95 transition-transform"
          >
            {copiedTarget === 'stock' ? (
              <>
                <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <span className="text-emerald-700 dark:text-emerald-300">Kopyalandı!</span>
              </>
            ) : (
              <>
                <Copy className="w-4 h-4" />
                <span>Panoya Kopyala</span>
              </>
            )}
          </button>

          <a
            href={`https://wa.me/?text=${encodeURIComponent(stockReport)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[44px] px-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 active:scale-95 transition-transform"
          >
            <Send className="w-4 h-4" />
            <span>WhatsApp&apos;ta Paylaş</span>
          </a>
        </div>
      </section>

      {/* Gün Sonu Satış Raporu */}
      <section className="rounded-3xl bg-white dark:bg-[#131A2A] border border-slate-200/80 dark:border-slate-800 p-4 shadow-[0_2px_10px_-3px_rgba(15,23,42,0.06)] space-y-3">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-9 h-9 rounded-2xl bg-[#E8ECFA] dark:bg-blue-500/20 text-[#1428A0] dark:text-blue-300 flex items-center justify-center shrink-0">
            <FileText className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <h2 className="text-sm font-extrabold text-slate-900 dark:text-slate-50 truncate">
              Gün Sonu Satış Raporu
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Bugünkü satışlar ve danışman dağılımı
            </p>
          </div>
        </div>

        <pre className="max-h-56 overflow-y-auto rounded-2xl bg-slate-50 dark:bg-[#0B0F1A] border border-slate-200/80 dark:border-slate-800 p-3 font-mono text-[11px] leading-relaxed text-slate-700 dark:text-slate-200 whitespace-pre-wrap break-words">
          {salesReport}
        </pre>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => void handleCopy('sales', salesReport)}
            className="min-h-[44px] px-3 rounded-2xl bg-slate-100 dark:bg-[#1B2438] text-slate-800 dark:text-slate-100 text-xs font-extrabold flex items-center justify-center gap-1.5 active:scale-95 transition-transform"
          >
            {copiedTarget === 'sales' ? (
              <>
                <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <span className="text-emerald-700 dark:text-emerald-300">Kopyalandı!</span>
              </>
            ) : (
              <>
                <Copy className="w-4 h-4" />
                <span>Panoya Kopyala</span>
              </>
            )}
          </button>

          <a
            href={`https://wa.me/?text=${encodeURIComponent(salesReport)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[44px] px-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 active:scale-95 transition-transform"
          >
            <Send className="w-4 h-4" />
            <span>WhatsApp&apos;ta Paylaş</span>
          </a>
        </div>
      </section>

      <NoteImportSheet
        isOpen={isNoteImportOpen}
        onClose={() => setIsNoteImportOpen(false)}
      />
    </div>
  );
}
