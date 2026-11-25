import { useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';

export interface LoginScreenProps {
  onSignIn: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  storeCode?: string;
}

export function LoginScreen({ onSignIn, storeCode }: LoginScreenProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) {
      return;
    }

    const cleanEmail = email.trim();
    const cleanPassword = password.trim();

    if (!cleanEmail) {
      setError('Lütfen danışman e-postasını veya kısa adını girin.');
      return;
    }
    if (!cleanPassword) {
      setError('Lütfen erişim anahtarını girin.');
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      const res = await onSignIn(cleanEmail, cleanPassword);
      if (!res.ok) {
        setError(res.error ?? 'Giriş yapılamadı. Bilgilerinizi kontrol edin.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F6F9] dark:bg-[#0B0F17] text-slate-900 dark:text-slate-100 flex flex-col items-center justify-center px-4 py-8">
      <div className="w-full max-w-md space-y-5">
        {/* Marka Üst Başlık */}
        <div className="flex flex-col items-center text-center space-y-2.5">
          <div className="w-14 h-14 rounded-3xl bg-gradient-to-br from-[#1428A0] to-[#2962FF] dark:from-[#2962FF] dark:to-[#1D4ED8] text-white flex items-center justify-center shadow-lg shadow-[#1428A0]/25">
            <Smartphone className="w-7 h-7" />
          </div>
          <div>
            <h1 className="text-xl font-extrabold tracking-tight text-slate-900 dark:text-slate-50">
              Samsung Stok
            </h1>
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Teknosa • Mağaza Ekip Girişi
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200/80 dark:border-emerald-500/30 text-[11px] font-extrabold text-emerald-700 dark:text-emerald-300">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>
              Korumalı Erişim{storeCode ? ` • ${storeCode}` : ''}
            </span>
          </span>
        </div>

        {/* Giriş Kartı */}
        <div className="rounded-3xl bg-white dark:bg-[#131A2A] border border-slate-200/90 dark:border-slate-800 shadow-[0_12px_32px_-8px_rgba(15,23,42,0.12)] p-5 sm:p-6">
          <div className="mb-4">
            <h2 className="text-base font-extrabold text-slate-900 dark:text-slate-50">
              Danışman Oturumu Aç
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Size tanımlanan hesap adı ve erişim anahtarı ile devam edin.
            </p>
          </div>

          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            <div>
              <label
                htmlFor="login-email-input"
                className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Danışman Hesabı (E-posta)
              </label>
              <div className="relative flex items-center">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none" />
                <input
                  id="login-email-input"
                  type="text"
                  inputMode="email"
                  autoCapitalize="none"
                  autoCorrect="off"
                  autoComplete="username"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="xyz@teknosa.app"
                  className="w-full min-h-[46px] pl-10 pr-3.5 rounded-2xl bg-slate-50 dark:bg-[#1B2438] border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-900 dark:text-slate-50 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1428A0]/40 dark:focus:ring-blue-500/40"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="login-access-key-input"
                className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Erişim Anahtarı (Şifre)
              </label>
              <div className="relative flex items-center">
                <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none" />
                <input
                  id="login-access-key-input"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="Erişim anahtarını girin..."
                  className="w-full min-h-[46px] pl-10 pr-12 rounded-2xl bg-slate-50 dark:bg-[#1B2438] border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-900 dark:text-slate-50 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1428A0]/40 dark:focus:ring-blue-500/40"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Anahtarı gizle' : 'Anahtarı göster'}
                  className="min-w-[42px] min-h-[42px] absolute right-1 flex items-center justify-center rounded-xl text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-100"
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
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
              {submitting ? 'Giriş yapılıyor...' : 'Giriş Yap'}
            </button>
          </form>

          <div className="mt-4 pt-3.5 border-t border-slate-200/70 dark:border-slate-800 flex items-start gap-2 text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
            <Lock className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            <span>
              Oturumunuz bu cihazda açık kalır. Yeni kullanıcılar yalnızca yönetici tarafından tanımlanır.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
