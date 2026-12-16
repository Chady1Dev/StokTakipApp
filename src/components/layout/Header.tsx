import { Loader2, Moon, Sun } from 'lucide-react';
import { useInventory } from '../../store/InventoryContext';
import type { StockVariant } from '../../types/inventory';
import { BrandLogo } from '../common/BrandLogo';
import { NotificationBell } from './NotificationBell';

export interface HeaderProps {
  onOpenSettingsTab: () => void;
  onSelectVariant?: (variant: StockVariant) => void;
}

export function Header({ onOpenSettingsTab, onSelectVariant }: HeaderProps) {
  const { staffName, theme, syncStatus, toggleTheme } = useInventory();

  const staffInitial = (staffName.trim().charAt(0) || 'S').toLocaleUpperCase('tr-TR');
  const isCloudActive = syncStatus.mode === 'cloud' && syncStatus.state === 'synced';
  const isCloudSyncing = syncStatus.mode === 'cloud' && syncStatus.state === 'syncing';

  return (
    <header className="sticky top-0 z-30 pt-safe bg-[#F4F6F9]/90 dark:bg-[#0B0F1A]/90 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800/80">
      <div className="max-w-md mx-auto px-2.5 sm:px-3 py-2 flex items-center justify-between gap-1.5 min-w-0">
        {/* Sol: Marka ve Mağaza Adı */}
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
          <BrandLogo className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl sm:rounded-2xl shadow-sm shadow-[#1428A0]/25 shrink-0" />
          <div className="min-w-0">
            <h1 className="text-[13px] sm:text-sm font-extrabold tracking-tight text-slate-900 dark:text-slate-50 truncate leading-tight">
              Samsung Stok
            </h1>
            <p className="text-[10px] sm:text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate leading-tight">
              Teknosa
            </p>
          </div>
        </div>

        {/* Sağ: Canlı Senkronizasyon + Danışman + Tema */}
        <div className="flex items-center gap-1 shrink-0">
          <div
            role="status"
            aria-label="Senkronizasyon durumu"
            className="h-7 sm:h-8 px-2 rounded-full bg-white dark:bg-[#131A2A] border border-slate-200/90 dark:border-slate-800 shadow-xs flex items-center gap-1 text-[10px] sm:text-[11px] font-semibold text-slate-700 dark:text-slate-200 select-none"
          >
            {isCloudActive ? (
              <>
                <span className="relative flex h-1.5 w-1.5 shrink-0">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                  <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-emerald-500" />
                </span>
                <span className="text-emerald-700 dark:text-emerald-400 font-bold">Aktif</span>
              </>
            ) : isCloudSyncing ? (
              <>
                <Loader2 className="w-3 h-3 text-[#1428A0] dark:text-blue-400 animate-spin shrink-0" />
                <span className="text-[#1428A0] dark:text-blue-300 font-bold">Bağlanıyor</span>
              </>
            ) : (
              <>
                <span className="h-1.5 w-1.5 rounded-full bg-rose-500 shrink-0" />
                <span className="text-rose-600 dark:text-rose-400 font-bold">Hata</span>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={onOpenSettingsTab}
            aria-label={`Aktif danışman ${staffName}, ayarlara git`}
            className="h-8 sm:h-9 pl-1 pr-2 rounded-full bg-white dark:bg-[#131A2A] border border-slate-200/90 dark:border-slate-800 shadow-xs flex items-center gap-1 active:scale-95 transition-transform"
          >
            <span className="w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-[#E8ECFA] dark:bg-blue-500/20 text-[#1428A0] dark:text-blue-300 text-[10px] sm:text-[11px] font-extrabold flex items-center justify-center shrink-0">
              {staffInitial}
            </span>
            <span className="max-w-[44px] sm:max-w-[52px] truncate text-[11px] sm:text-xs font-bold text-slate-800 dark:text-slate-100">
              {staffName}
            </span>
          </button>

          <NotificationBell onSelectVariant={onSelectVariant} />

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Aydınlık temaya geç' : 'Karanlık temaya geç'}
            className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-white dark:bg-[#131A2A] border border-slate-200/90 dark:border-slate-800 shadow-xs flex items-center justify-center text-slate-600 dark:text-slate-300 active:scale-95 transition-transform"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </div>
    </header>
  );
}
