import { useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Eye,
  EyeOff,
  KeyRound,
  LogOut,
  Moon,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import type { ThemeMode } from '../../types/inventory';
import { BrandLogo } from '../common/BrandLogo';

export interface ResetPasswordScreenProps {
  email?: string;
  onSubmit: (newPassword: string) => Promise<{ ok: boolean; error?: string }>;
  onSignOut?: () => Promise<void>;
  theme?: ThemeMode;
  onToggleTheme?: () => void;
}

export function ResetPasswordScreen({
  email,
  onSubmit,
  onSignOut,
  theme,
  onToggleTheme,
}: ResetPasswordScreenProps) {
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) {
      return;
    }

    if (!newPassword || newPassword.length < 6) {
      setError('Yeni şifreniz en az 6 karakter olmalıdır.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Girdiğiniz şifreler eşleşmiyor.');
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      const res = await onSubmit(newPassword);
      if (!res.ok) {
        setError(res.error ?? 'Şifre güncellenemedi. Lütfen tekrar deneyin.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen relative overflow-hidden bg-[#F4F6F9] dark:bg-[#0B0F17] text-slate-900 dark:text-slate-100 flex flex-col items-center justify-center px-4 py-8 pt-safe pb-safe">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-28 -left-24 w-72 h-72 rounded-full bg-[#1428A0]/15 dark:bg-[#2962FF]/20 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 -right-24 w-72 h-72 rounded-full bg-[#F58220]/15 dark:bg-[#F58220]/12 blur-3xl"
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
        <div className="flex flex-col items-center text-center space-y-2.5">
          <BrandLogo className="w-14 h-14 rounded-3xl shadow-md shadow-[#1428A0]/25" />
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#E8ECFA] dark:bg-blue-500/20 text-[11px] font-extrabold text-[#1428A0] dark:text-blue-300">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Şifre Yenileme</span>
          </span>
        </div>

        <div className="rounded-3xl bg-white/95 dark:bg-[#131A2A]/95 backdrop-blur-md border border-slate-200/90 dark:border-slate-800 shadow-[0_14px_36px_-10px_rgba(15,23,42,0.14)] p-5 sm:p-6 space-y-4">
          <div>
            <h1 className="text-base font-extrabold text-slate-900 dark:text-slate-50">
              Yeni Şifre Belirle
            </h1>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {email
                ? `${email} hesabı için yeni şifrenizi girin.`
                : 'Hesabınız için yeni şifrenizi girin.'}
            </p>
          </div>

          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3.5">
            <div>
              <label
                htmlFor="reset-password-input"
                className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Yeni Şifre
              </label>
              <div className="relative flex items-center">
                <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none" />
                <input
                  id="reset-password-input"
                  type={showNew ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => {
                    setNewPassword(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="Yeni şifrenizi girin..."
                  className="w-full min-h-[46px] pl-10 pr-12 rounded-2xl bg-slate-50 dark:bg-[#1B2438] border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-900 dark:text-slate-50 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1428A0]/40 dark:focus:ring-blue-500/40"
                />
                <button
                  type="button"
                  onClick={() => setShowNew((prev) => !prev)}
                  aria-label={showNew ? 'Şifreyi gizle' : 'Şifreyi göster'}
                  className="min-w-[42px] min-h-[42px] absolute right-1 flex items-center justify-center rounded-xl text-slate-500 dark:text-slate-400"
                >
                  {showNew ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="reset-confirm-input"
                className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Yeni Şifre (Tekrar)
              </label>
              <div className="relative flex items-center">
                <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none" />
                <input
                  id="reset-confirm-input"
                  type={showConfirm ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="Yeni şifrenizi tekrar girin..."
                  className="w-full min-h-[46px] pl-10 pr-12 rounded-2xl bg-slate-50 dark:bg-[#1B2438] border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-900 dark:text-slate-50 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1428A0]/40 dark:focus:ring-blue-500/40"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirm((prev) => !prev)}
                  aria-label={showConfirm ? 'Tekrar şifreyi gizle' : 'Tekrar şifreyi göster'}
                  className="min-w-[42px] min-h-[42px] absolute right-1 flex items-center justify-center rounded-xl text-slate-500 dark:text-slate-400"
                >
                  {showConfirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-2xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 px-3.5 py-2.5 flex items-start gap-2 text-xs font-bold text-rose-700 dark:text-rose-300"
              >
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[48px] rounded-2xl bg-[#1428A0] hover:bg-[#102085] dark:bg-[#2962FF] dark:hover:bg-[#1E54E7] text-white text-sm font-extrabold shadow-md shadow-[#1428A0]/25 active:scale-[0.99] transition-transform disabled:opacity-60"
            >
              {submitting ? 'Kaydediliyor...' : 'Yeni Şifreyi Kaydet'}
            </button>
          </form>

          {onSignOut && (
            <button
              type="button"
              onClick={() => void onSignOut()}
              className="w-full min-h-[42px] rounded-2xl bg-slate-100 dark:bg-[#1B2438] text-slate-600 dark:text-slate-300 text-xs font-extrabold flex items-center justify-center gap-1.5"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Vazgeç ve Çıkış Yap</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
