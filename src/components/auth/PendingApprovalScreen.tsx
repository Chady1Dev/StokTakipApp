import { useState } from 'react';
import {
  Ban,
  Clock3,
  LogOut,
  Moon,
  RefreshCw,
  ShieldX,
  Sun,
} from 'lucide-react';
import type { MemberStatus, ThemeMode } from '../../types/inventory';
import { BrandLogo } from '../common/BrandLogo';

export interface PendingApprovalScreenProps {
  status: Exclude<MemberStatus, 'approved'>;
  email: string;
  fullName?: string;
  storeCode?: string;
  errorMessage?: string | null;
  onRefresh: () => Promise<void>;
  onSignOut: () => Promise<void>;
  theme?: ThemeMode;
  onToggleTheme?: () => void;
}

const STATUS_META: Record<
  Exclude<MemberStatus, 'approved'>,
  {
    title: string;
    description: string;
    badge: string;
    badgeClass: string;
    iconBgClass: string;
  }
> = {
  pending: {
    title: 'Onay Bekleniyor',
    description:
      'Hesabınız oluşturuldu ve süper admin onayına gönderildi. Onaylandığında mağaza stok verilerine erişebilirsiniz.',
    badge: 'İncelemede',
    badgeClass:
      'bg-amber-50 dark:bg-amber-500/15 border-amber-200/80 dark:border-amber-500/30 text-amber-700 dark:text-amber-300',
    iconBgClass: 'bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300',
  },
  rejected: {
    title: 'Başvuru Reddedildi',
    description:
      'Üyelik başvurunuz süper admin tarafından onaylanmadı. Bir hata olduğunu düşünüyorsanız yöneticinizle iletişime geçin.',
    badge: 'Reddedildi',
    badgeClass:
      'bg-rose-50 dark:bg-rose-500/15 border-rose-200/80 dark:border-rose-500/30 text-rose-700 dark:text-rose-300',
    iconBgClass: 'bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300',
  },
  disabled: {
    title: 'Hesap Pasife Alındı',
    description:
      'Bu hesabın mağaza erişimi geçici olarak durduruldu. Yeniden etkinleştirilmesi için süper admin ile iletişime geçin.',
    badge: 'Pasif',
    badgeClass:
      'bg-slate-100 dark:bg-slate-500/15 border-slate-200 dark:border-slate-600/40 text-slate-700 dark:text-slate-300',
    iconBgClass: 'bg-slate-200/80 dark:bg-slate-700/60 text-slate-700 dark:text-slate-200',
  },
};

export function PendingApprovalScreen({
  status,
  email,
  fullName,
  storeCode,
  errorMessage,
  onRefresh,
  onSignOut,
  theme,
  onToggleTheme,
}: PendingApprovalScreenProps) {
  const [refreshing, setRefreshing] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const meta = STATUS_META[status];

  const handleRefresh = async () => {
    if (refreshing || signingOut) {
      return;
    }
    setRefreshing(true);
    try {
      await onRefresh();
    } finally {
      setRefreshing(false);
    }
  };

  const handleSignOut = async () => {
    if (signingOut) {
      return;
    }
    setSigningOut(true);
    try {
      await onSignOut();
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <div className="min-h-screen relative overflow-hidden bg-[#F4F6F9] dark:bg-[#0B0F17] text-slate-900 dark:text-slate-100 flex flex-col items-center justify-center px-4 py-8 pt-safe pb-safe">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-28 -left-24 w-72 h-72 rounded-full bg-[#1428A0]/12 dark:bg-[#2962FF]/18 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 -right-24 w-72 h-72 rounded-full bg-[#F58220]/12 dark:bg-[#F58220]/10 blur-3xl"
      />

      {onToggleTheme && (
        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={theme === 'dark' ? 'Aydınlık temaya geç' : 'Karanlık temaya geç'}
          className="fixed top-4 right-4 z-20 mt-safe w-10 h-10 rounded-2xl bg-white/85 dark:bg-[#131A2A]/85 backdrop-blur-md border border-slate-200/80 dark:border-slate-700/80 text-slate-700 dark:text-slate-200 flex items-center justify-center shadow-sm active:scale-95 transition-transform"
        >
          {theme === 'dark' ? (
            <Sun className="w-4 h-4 text-amber-400" />
          ) : (
            <Moon className="w-4 h-4 text-[#1428A0]" />
          )}
        </button>
      )}

      <div className="relative z-10 w-full max-w-md space-y-5">
        <div className="flex flex-col items-center text-center space-y-2">
          <BrandLogo className="w-14 h-14 rounded-3xl shadow-md shadow-[#1428A0]/25" />
          <p className="text-xs font-extrabold text-slate-500 dark:text-slate-400">
            Samsung Stok{storeCode ? ` • ${storeCode}` : ''}
          </p>
        </div>

        <div className="rounded-3xl bg-white/95 dark:bg-[#131A2A]/95 backdrop-blur-md border border-slate-200/90 dark:border-slate-800 shadow-[0_14px_36px_-10px_rgba(15,23,42,0.14)] p-6 text-center space-y-4">
          <div className="flex justify-center">
            <span
              className={`w-14 h-14 rounded-3xl flex items-center justify-center ${meta.iconBgClass}`}
            >
              {status === 'pending' && <Clock3 className="w-7 h-7" />}
              {status === 'rejected' && <ShieldX className="w-7 h-7" />}
              {status === 'disabled' && <Ban className="w-7 h-7" />}
            </span>
          </div>

          <div className="space-y-2">
            <span
              className={`inline-flex items-center px-3 py-0.5 rounded-full border text-[11px] font-extrabold ${meta.badgeClass}`}
            >
              {meta.badge}
            </span>
            <h1 className="text-lg font-extrabold text-slate-900 dark:text-slate-50">
              {meta.title}
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              {meta.description}
            </p>
          </div>

          <div className="rounded-2xl bg-slate-50 dark:bg-[#1B2438] border border-slate-200/80 dark:border-slate-700/80 px-4 py-3 text-left space-y-1">
            {fullName && (
              <p className="text-xs font-extrabold text-slate-800 dark:text-slate-100 truncate">
                {fullName}
              </p>
            )}
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 truncate">
              {email}
            </p>
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="rounded-2xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 px-3.5 py-2.5 text-xs font-bold text-rose-700 dark:text-rose-300 text-left"
            >
              {errorMessage}
            </div>
          )}

          <div className="grid grid-cols-1 gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => void handleRefresh()}
              disabled={refreshing || signingOut}
              className="w-full min-h-[46px] rounded-2xl bg-[#1428A0] hover:bg-[#102085] dark:bg-[#2962FF] dark:hover:bg-[#1E54E7] text-white text-sm font-extrabold flex items-center justify-center gap-2 shadow-md shadow-[#1428A0]/20 active:scale-[0.99] transition-transform disabled:opacity-60"
            >
              <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
              <span>{refreshing ? 'Kontrol ediliyor...' : 'Durumu Yenile'}</span>
            </button>

            <button
              type="button"
              onClick={() => void handleSignOut()}
              disabled={signingOut}
              className="w-full min-h-[44px] rounded-2xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs font-extrabold flex items-center justify-center gap-2 active:scale-[0.99] transition-transform disabled:opacity-60"
            >
              <LogOut className="w-4 h-4" />
              <span>{signingOut ? 'Çıkış yapılıyor...' : 'Çıkış Yap'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
