import { BarChart3, History, Package, Settings, Target } from 'lucide-react';

export type NavTab = 'stock' | 'movements' | 'targets' | 'reports' | 'settings';

export interface BottomNavProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
}

export function BottomNav({ activeTab, onSelectTab }: BottomNavProps) {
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
      <div className="max-w-md mx-auto grid grid-cols-5 items-center px-1.5 pt-1 pb-1.5">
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

        <button
          type="button"
          onClick={() => onSelectTab('targets')}
          className={tabClass('targets')}
        >
          <Target className="w-5 h-5" />
          <span className="text-[11px] leading-none">Hedefler</span>
          {activeTab === 'targets' && (
            <span className="absolute top-0.5 w-5 h-0.5 rounded-full bg-[#1428A0] dark:bg-[#60A5FA]" />
          )}
        </button>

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
