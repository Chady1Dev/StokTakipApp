import { BarChart3, History, Package, ScanBarcode, Settings } from 'lucide-react';

export type NavTab = 'stock' | 'movements' | 'reports' | 'settings';

export interface BottomNavProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  onOpenScanner: () => void;
}

export function BottomNav({ activeTab, onSelectTab, onOpenScanner }: BottomNavProps) {
  const tabClass = (tab: NavTab) =>
    `min-h-[48px] min-w-[42px] flex flex-col items-center justify-center gap-0.5 rounded-2xl transition-colors relative ${
      activeTab === tab
        ? 'text-[#1428A0] dark:text-[#60A5FA] font-bold'
        : 'text-slate-500 dark:text-slate-400 font-medium hover:text-slate-800 dark:hover:text-slate-200'
    }`;

  return (
    <nav
      aria-label="Ana menü"
      className="fixed bottom-0 inset-x-0 z-30 bg-white/95 dark:bg-[#131A2A]/95 backdrop-blur-md border-t border-slate-200/80 dark:border-slate-800 pb-safe"
    >
      <div className="max-w-md mx-auto grid grid-cols-5 items-end px-1.5 pt-1 pb-1.5">
        <button type="button" onClick={() => onSelectTab('stock')} className={tabClass('stock')}>
          <Package className="w-5 h-5" />
          <span className="text-[11px] leading-none">Stok</span>
          {activeTab === 'stock' && (
            <span className="absolute top-0.5 w-5 h-0.5 rounded-full bg-[#1428A0] dark:bg-[#60A5FA]" />
          )}
        </button>

        <button
          type="button"
          onClick={() => onSelectTab('movements')}
          className={tabClass('movements')}
        >
          <History className="w-5 h-5" />
          <span className="text-[11px] leading-none">Hareketler</span>
          {activeTab === 'movements' && (
            <span className="absolute top-0.5 w-5 h-0.5 rounded-full bg-[#1428A0] dark:bg-[#60A5FA]" />
          )}
        </button>

        {/* Orta Barkod Tara FAB */}
        <div className="flex flex-col items-center justify-end -mt-6">
          <button
            type="button"
            onClick={onOpenScanner}
            aria-label="Barkod veya IMEI tara"
            className="w-14 h-14 rounded-full bg-gradient-to-br from-[#1428A0] to-[#2962FF] dark:from-[#2962FF] dark:to-[#1D4ED8] text-white shadow-lg shadow-[#1428A0]/35 dark:shadow-blue-600/35 ring-4 ring-[#F4F6F9] dark:ring-[#0B0F1A] flex items-center justify-center active:scale-95 transition-transform"
          >
            <ScanBarcode className="w-6 h-6" />
          </button>
          <span className="mt-1 text-[11px] font-extrabold text-[#1428A0] dark:text-[#60A5FA] leading-none">
            Tara
          </span>
        </div>

        <button
          type="button"
          onClick={() => onSelectTab('reports')}
          className={tabClass('reports')}
        >
          <BarChart3 className="w-5 h-5" />
          <span className="text-[11px] leading-none">Rapor</span>
          {activeTab === 'reports' && (
            <span className="absolute top-0.5 w-5 h-0.5 rounded-full bg-[#1428A0] dark:bg-[#60A5FA]" />
          )}
        </button>

        <button
          type="button"
          onClick={() => onSelectTab('settings')}
          className={tabClass('settings')}
        >
          <Settings className="w-5 h-5" />
          <span className="text-[11px] leading-none">Ayarlar</span>
          {activeTab === 'settings' && (
            <span className="absolute top-0.5 w-5 h-0.5 rounded-full bg-[#1428A0] dark:bg-[#60A5FA]" />
          )}
        </button>
      </div>
    </nav>
  );
}
