import { Loader2, Moon, Smartphone, Sun } from 'lucide-react';
import { useInventory } from '../../store/InventoryContext';

export interface HeaderProps {
  onOpenSyncSheet: () => void;
  onOpenSettingsTab: () => void;
}

export function Header({ onOpenSyncSheet, onOpenSettingsTab }: HeaderProps) {
  const { staffName, theme, syncStatus, toggleTheme } = useInventory();

  const staffInitial = (staffName.trim().charAt(0) || 'M').toLocaleUpperCase('tr-TR');
  const peerCount = syncStatus.onlinePeers.length;
  const peerBadgeText = peerCount >= 2 ? `${peerCount} Kişi` : `${peerCount} Aktif`;

  return (
    <header className="sticky top-0 z-30 pt-safe bg-[#F4F6F9]/90 dark:bg-[#0B0F1A]/90 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800/80">
      <div className="max-w-md mx-auto px-3 py-2.5 flex items-center justify-between gap-1.5 min-w-0">
        {/* Sol: Marka ve Mağaza Adı */}
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-9 h-9 rounded-2xl bg-gradient-to-br from-[#1428A0] to-[#2962FF] dark:from-[#2962FF] dark:to-[#1D4ED8] text-white flex items-center justify-center shadow-sm shadow-[#1428A0]/20 shrink-0">
            <Smartphone className="w-4.5 h-4.5" />
          </div>
          <div className="min-w-0">
            <h1 className="text-sm font-extrabold tracking-tight text-slate-900 dark:text-slate-50 whitespace-nowrap leading-tight">
              Samsung Stok
            </h1>
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate leading-tight">
              Teknosa Stand
            </p>
          </div>
        </div>

        {/* Sağ: Canlı Senkronizasyon + Danışman + Tema */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onOpenSyncSheet}
            aria-label="Bulut senkronizasyon durumunu aç"
            className="min-h-[40px] px-2 rounded-full bg-white dark:bg-[#131A2A] border border-slate-200/90 dark:border-slate-800 shadow-xs flex items-center gap-1 text-xs font-semibold text-slate-700 dark:text-slate-200 active:scale-95 transition-transform"
          >
            {syncStatus.mode === 'cloud' ? (
              syncStatus.state === 'synced' ? (
                <>
                  <span className="relative flex h-2 w-2 shrink-0">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
                  </span>
                  <span className="text-emerald-700 dark:text-emerald-400 font-bold">Canlı</span>
                  <span className="tabular-nums px-1.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold">
                    {peerBadgeText}
                  </span>
                </>
              ) : syncStatus.state === 'syncing' ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 text-[#1428A0] dark:text-blue-400 animate-spin shrink-0" />
                  <span className="text-[#1428A0] dark:text-blue-300 font-bold">Eşitleniyor</span>
                </>
              ) : syncStatus.state === 'offline' ? (
                <>
                  <span className="h-2 w-2 rounded-full bg-amber-500 shrink-0" />
                  <span className="text-amber-700 dark:text-amber-400 font-bold">Çevrimdışı</span>
                </>
              ) : (
                <>
                  <span className="h-2 w-2 rounded-full bg-rose-500 shrink-0" />
                  <span className="text-rose-600 dark:text-rose-400 font-bold">Hata</span>
                </>
              )
            ) : (
              <>
                <span className="h-2 w-2 rounded-full bg-slate-400 dark:bg-slate-500 shrink-0" />
                <span className="text-slate-600 dark:text-slate-300 font-semibold">Yerel</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onOpenSettingsTab}
            aria-label={`Aktif danışman ${staffName}, ayarlara git`}
            className="min-h-[40px] pl-1 pr-2 rounded-full bg-white dark:bg-[#131A2A] border border-slate-200/90 dark:border-slate-800 shadow-xs flex items-center gap-1 active:scale-95 transition-transform"
          >
            <span className="w-6 h-6 rounded-full bg-[#E8ECFA] dark:bg-blue-500/20 text-[#1428A0] dark:text-blue-300 text-[11px] font-extrabold flex items-center justify-center shrink-0">
              {staffInitial}
            </span>
            <span className="max-w-[48px] truncate text-xs font-bold text-slate-800 dark:text-slate-100">
              {staffName}
            </span>
          </button>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Aydınlık temaya geç' : 'Karanlık temaya geç'}
            className="min-w-[40px] min-h-[40px] rounded-full bg-white dark:bg-[#131A2A] border border-slate-200/90 dark:border-slate-800 shadow-xs flex items-center justify-center text-slate-600 dark:text-slate-300 active:scale-95 transition-transform"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </div>
    </header>
  );
}
