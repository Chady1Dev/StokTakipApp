import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  Moon,
  ShieldCheck,
  Sun,
  User,
} from 'lucide-react';
import type { ThemeMode } from '../../types/inventory';
import { BrandLogo } from '../common/BrandLogo';

type AuthMode = 'signin' | 'signup' | 'forgot';

export interface LoginScreenProps {
  onSignIn: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  onSignUp?: (
    fullName: string,
    email: string,
    password: string
  ) => Promise<{ ok: boolean; needsEmailConfirmation?: boolean; error?: string }>;
  onGoogleSignIn?: () => Promise<{ ok: boolean; error?: string }>;
  onForgotPassword?: (email: string) => Promise<{ ok: boolean; error?: string }>;
  storeCode?: string;
  theme?: ThemeMode;
  onToggleTheme?: () => void;
}

function getPasswordStrength(password: string): {
  score: number;
  label: string;
  barClass: string;
} {
  if (!password) {
    return { score: 0, label: '', barClass: 'bg-slate-200 dark:bg-slate-700' };
  }
  let score = 0;
  if (password.length >= 6) score += 1;
  if (password.length >= 10) score += 1;
  if (/[A-ZÇĞİÖŞÜ]/.test(password) && /[a-zçğıöşü]/.test(password)) score += 1;
  if (/\d/.test(password) || /[^A-Za-z0-9ÇĞİÖŞÜçğıöşü]/.test(password)) score += 1;

  if (score <= 1) {
    return { score: 1, label: 'Zayıf', barClass: 'bg-rose-500' };
  }
  if (score === 2) {
    return { score: 2, label: 'Orta', barClass: 'bg-amber-500' };
  }
  if (score === 3) {
    return { score: 3, label: 'İyi', barClass: 'bg-blue-500' };
  }
  return { score: 4, label: 'Güçlü', barClass: 'bg-emerald-500' };
}

function GoogleIcon() {
  return (
    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
      />
    </svg>
  );
}

export function LoginScreen({
  onSignIn,
  onSignUp,
  onGoogleSignIn,
  onForgotPassword,
  storeCode,
  theme,
  onToggleTheme,
}: LoginScreenProps) {
  const [mode, setMode] = useState<AuthMode>('signin');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [signUpCompleted, setSignUpCompleted] = useState(false);
  const [forgotSent, setForgotSent] = useState(false);

  // Tarayıcı geri tuşu ile OAuth dönüşünde takılı kalan yüklenme durumunu sıfırla
  useEffect(() => {
    const resetGoogleLoading = () => setGoogleLoading(false);
    window.addEventListener('pageshow', resetGoogleLoading);
    return () => window.removeEventListener('pageshow', resetGoogleLoading);
  }, []);

  const strength = getPasswordStrength(password);
  const showModeTabs = Boolean(onSignUp);

  const switchMode = (nextMode: AuthMode) => {
    if (googleLoading) {
      return;
    }
    setMode(nextMode);
    setError(null);
    setInfoMessage(null);
    setSignUpCompleted(false);
    setForgotSent(false);
    setPassword('');
    setConfirmPassword('');
    setShowPassword(false);
    setShowConfirmPassword(false);
  };

  const handleSignInSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) {
      return;
    }

    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setError('Lütfen danışman e-postasını veya kısa adını girin.');
      return;
    }
    if (!password) {
      setError('Lütfen şifrenizi girin.');
      return;
    }

    setError(null);
    setInfoMessage(null);
    setSubmitting(true);
    try {
      const res = await onSignIn(cleanEmail, password);
      if (!res.ok) {
        setError(res.error ?? 'Giriş yapılamadı. Bilgilerinizi kontrol edin.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignUpSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting || !onSignUp) {
      return;
    }

    const cleanName = fullName.trim();
    const cleanEmail = email.trim().toLowerCase();

    if (!cleanName || cleanName.length < 2) {
      setError('Lütfen adınızı ve soyadınızı girin.');
      return;
    }
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError('Lütfen geçerli bir e-posta adresi girin.');
      return;
    }
    if (cleanEmail.endsWith('@teknosa.app')) {
      setError('Yeni üyelik için lütfen gerçek bir e-posta adresi kullanın.');
      return;
    }
    if (!password || password.length < 6) {
      setError('Şifreniz en az 6 karakter olmalıdır.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Girdiğiniz şifreler eşleşmiyor.');
      return;
    }

    setError(null);
    setInfoMessage(null);
    setSubmitting(true);
    try {
      const res = await onSignUp(cleanName, cleanEmail, password);
      if (!res.ok) {
        setError(res.error ?? 'Kayıt oluşturulamadı. Bilgilerinizi kontrol edin.');
        return;
      }
      if (res.needsEmailConfirmation) {
        setSignUpCompleted(true);
        setInfoMessage(
          'Başvurunuz alındı! Lütfen e-posta kutunuzdaki doğrulama bağlantısına tıklayın. Ardından süper admin onayınızla erişiminiz açılır.'
        );
        setPassword('');
        setConfirmPassword('');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting || !onForgotPassword) {
      return;
    }

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError('Lütfen geçerli bir e-posta adresi girin.');
      return;
    }

    setError(null);
    setInfoMessage(null);
    setSubmitting(true);
    try {
      const res = await onForgotPassword(cleanEmail);
      if (!res.ok) {
        setError(res.error ?? 'Şifre sıfırlama bağlantısı gönderilemedi.');
        return;
      }
      setForgotSent(true);
      setInfoMessage(
        'Şifre sıfırlama bağlantısı e-posta adresinize gönderildi. Lütfen gelen kutunuzu ve spam klasörünü kontrol edin.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleClick = async () => {
    if (!onGoogleSignIn || googleLoading || submitting) {
      return;
    }
    setError(null);
    setInfoMessage(null);
    setGoogleLoading(true);
    try {
      const res = await onGoogleSignIn();
      if (!res.ok) {
        setError(res.error ?? 'Google ile giriş başlatılamadı.');
        setGoogleLoading(false);
      }
    } catch {
      setError('Google ile giriş başlatılamadı.');
      setGoogleLoading(false);
    }
  };

  return (
    <div className="min-h-screen relative overflow-hidden bg-[#F4F6F9] dark:bg-[#0B0F17] text-slate-900 dark:text-slate-100 flex flex-col items-center justify-center px-4 py-8 pt-safe pb-safe">
      {/* İnce Samsung Blue + Teknosa Orange ambiyans ışığı */}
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
        {/* Marka Üst Başlık */}
        <div className="flex flex-col items-center text-center space-y-2.5">
          <div className="relative">
            <div
              aria-hidden="true"
              className="absolute inset-0 rounded-3xl bg-gradient-to-tr from-[#1428A0]/35 via-transparent to-[#F58220]/30 blur-xl scale-125"
            />
            <BrandLogo className="relative w-16 h-16 rounded-3xl shadow-lg shadow-[#1428A0]/30 ring-1 ring-white/50 dark:ring-white/10" />
          </div>
          <div>
            <h1 className="text-xl font-extrabold tracking-tight text-slate-900 dark:text-slate-50">
              Samsung Stok
            </h1>
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Teknosa • Mağaza Ekip Girişi
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50/90 dark:bg-emerald-500/15 border border-emerald-200/80 dark:border-emerald-500/30 text-[11px] font-extrabold text-emerald-700 dark:text-emerald-300">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Korumalı Erişim{storeCode ? ` • ${storeCode}` : ''}</span>
          </span>
        </div>

        {/* Giriş / Kayıt / Şifre Sıfırlama Kartı */}
        <div className="rounded-3xl bg-white/95 dark:bg-[#131A2A]/95 backdrop-blur-md border border-slate-200/90 dark:border-slate-800 shadow-[0_14px_36px_-10px_rgba(15,23,42,0.14)] p-5 sm:p-6 space-y-4">
          {showModeTabs && mode !== 'forgot' && (
            <div
              role="tablist"
              aria-label="Oturum işlemi"
              className="grid grid-cols-2 p-1 rounded-2xl bg-slate-100 dark:bg-[#1B2438] gap-1"
            >
              <button
                type="button"
                role="tab"
                disabled={googleLoading}
                aria-selected={mode === 'signin'}
                onClick={() => switchMode('signin')}
                className={`min-h-[40px] rounded-xl text-xs font-extrabold transition-all disabled:opacity-60 ${
                  mode === 'signin'
                    ? 'bg-white dark:bg-[#131A2A] text-[#1428A0] dark:text-blue-400 shadow-xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                Giriş Yap
              </button>
              <button
                type="button"
                role="tab"
                disabled={googleLoading}
                aria-selected={mode === 'signup'}
                onClick={() => switchMode('signup')}
                className={`min-h-[40px] rounded-xl text-xs font-extrabold transition-all disabled:opacity-60 ${
                  mode === 'signup'
                    ? 'bg-white dark:bg-[#131A2A] text-[#1428A0] dark:text-blue-400 shadow-xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                Kayıt Ol
              </button>
            </div>
          )}

          {mode === 'signin' && (
            <>
              <div>
                <h2 className="text-base font-extrabold text-slate-900 dark:text-slate-50">
                  Danışman Oturumu Aç
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  E-posta adresiniz, kısa adınız veya Google hesabınızla devam edin.
                </p>
              </div>

              {onGoogleSignIn && (
                <>
                  <button
                    type="button"
                    onClick={() => void handleGoogleClick()}
                    disabled={googleLoading || submitting}
                    className="w-full min-h-[46px] px-4 rounded-2xl bg-white dark:bg-[#1B2438] border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-[#222D45] text-slate-800 dark:text-slate-100 text-sm font-bold shadow-xs flex items-center justify-center gap-2.5 active:scale-[0.99] transition-all disabled:opacity-60"
                  >
                    <GoogleIcon />
                    <span>{googleLoading ? 'Google’a yönlendiriliyor...' : 'Google ile Devam Et'}</span>
                  </button>

                  <div className="flex items-center gap-3 text-[11px] font-bold text-slate-400">
                    <span className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
                    <span>veya</span>
                    <span className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
                  </div>
                </>
              )}

              <form onSubmit={(e) => void handleSignInSubmit(e)} className="space-y-3.5">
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
                      placeholder="adiniz@gmail.com veya sefa"
                      className="w-full min-h-[46px] pl-10 pr-3.5 rounded-2xl bg-slate-50 dark:bg-[#1B2438] border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-900 dark:text-slate-50 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1428A0]/40 dark:focus:ring-blue-500/40"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label
                      htmlFor="login-access-key-input"
                      className="block text-xs font-bold text-slate-700 dark:text-slate-300"
                    >
                      Şifre
                    </label>
                    {onForgotPassword && (
                      <button
                        type="button"
                        disabled={googleLoading}
                        onClick={() => switchMode('forgot')}
                        className="text-[11px] font-extrabold text-[#1428A0] dark:text-blue-400 hover:underline disabled:opacity-50"
                      >
                        Şifremi Unuttum
                      </button>
                    )}
                  </div>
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
                      placeholder="Şifrenizi girin..."
                      className="w-full min-h-[46px] pl-10 pr-12 rounded-2xl bg-slate-50 dark:bg-[#1B2438] border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-900 dark:text-slate-50 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1428A0]/40 dark:focus:ring-blue-500/40"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Şifreyi gizle' : 'Şifreyi göster'}
                      className="min-w-[42px] min-h-[42px] absolute right-1 flex items-center justify-center rounded-xl text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-100"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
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
                  disabled={submitting || googleLoading}
                  className="w-full min-h-[48px] rounded-2xl bg-[#1428A0] hover:bg-[#102085] dark:bg-[#2962FF] dark:hover:bg-[#1E54E7] text-white text-sm font-extrabold shadow-md shadow-[#1428A0]/25 active:scale-[0.99] transition-transform disabled:opacity-60"
                >
                  {submitting ? 'Giriş yapılıyor...' : 'Giriş Yap'}
                </button>
              </form>
            </>
          )}

          {mode === 'signup' && onSignUp && (
            <>
              <div>
                <h2 className="text-base font-extrabold text-slate-900 dark:text-slate-50">
                  Üyelik Başvurusu Oluştur
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Google hesabınızla veya gerçek e-posta adresinizle başvurun; süper admin onayladığında erişiminiz açılır.
                </p>
              </div>

              {onGoogleSignIn && (
                <>
                  <button
                    type="button"
                    onClick={() => void handleGoogleClick()}
                    disabled={googleLoading || submitting}
                    className="w-full min-h-[46px] px-4 rounded-2xl bg-white dark:bg-[#1B2438] border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-[#222D45] text-slate-800 dark:text-slate-100 text-sm font-bold shadow-xs flex items-center justify-center gap-2.5 active:scale-[0.99] transition-all disabled:opacity-60"
                  >
                    <GoogleIcon />
                    <span>{googleLoading ? 'Google’a yönlendiriliyor...' : 'Google ile Başvur'}</span>
                  </button>

                  <div className="flex items-center gap-3 text-[11px] font-bold text-slate-400">
                    <span className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
                    <span>veya e-posta ile</span>
                    <span className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
                  </div>
                </>
              )}

              <form onSubmit={(e) => void handleSignUpSubmit(e)} className="space-y-3.5">
                <div>
                  <label
                    htmlFor="signup-name-input"
                    className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    Ad Soyad
                  </label>
                  <div className="relative flex items-center">
                    <User className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none" />
                    <input
                      id="signup-name-input"
                      type="text"
                      autoComplete="name"
                      value={fullName}
                      onChange={(e) => {
                        setFullName(e.target.value);
                        if (error) setError(null);
                      }}
                      placeholder="Örn: Sefa Yılmaz"
                      className="w-full min-h-[46px] pl-10 pr-3.5 rounded-2xl bg-slate-50 dark:bg-[#1B2438] border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-900 dark:text-slate-50 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1428A0]/40 dark:focus:ring-blue-500/40"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="signup-email-input"
                    className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    E-posta Adresi
                  </label>
                  <div className="relative flex items-center">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none" />
                    <input
                      id="signup-email-input"
                      type="email"
                      inputMode="email"
                      autoCapitalize="none"
                      autoCorrect="off"
                      autoComplete="email"
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        if (error) setError(null);
                      }}
                      placeholder="adiniz@gmail.com"
                      className="w-full min-h-[46px] pl-10 pr-3.5 rounded-2xl bg-slate-50 dark:bg-[#1B2438] border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-900 dark:text-slate-50 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1428A0]/40 dark:focus:ring-blue-500/40"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="signup-password-input"
                    className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    Şifre (en az 6 karakter)
                  </label>
                  <div className="relative flex items-center">
                    <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none" />
                    <input
                      id="signup-password-input"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        if (error) setError(null);
                      }}
                      placeholder="Güçlü bir şifre belirleyin..."
                      className="w-full min-h-[46px] pl-10 pr-12 rounded-2xl bg-slate-50 dark:bg-[#1B2438] border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-900 dark:text-slate-50 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1428A0]/40 dark:focus:ring-blue-500/40"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Şifreyi gizle' : 'Şifreyi göster'}
                      className="min-w-[42px] min-h-[42px] absolute right-1 flex items-center justify-center rounded-xl text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-100"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  {password.length > 0 && (
                    <div className="mt-2 space-y-1">
                      <div className="grid grid-cols-4 gap-1.5">
                        {[1, 2, 3, 4].map((step) => (
                          <span
                            key={step}
                            className={`h-1 rounded-full transition-colors ${
                              strength.score >= step
                                ? strength.barClass
                                : 'bg-slate-200 dark:bg-slate-700'
                            }`}
                          />
                        ))}
                      </div>
                      <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                        Şifre gücü: <span className="text-slate-700 dark:text-slate-200">{strength.label}</span>
                      </p>
                    </div>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="signup-confirm-password-input"
                    className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    Şifre (Tekrar)
                  </label>
                  <div className="relative flex items-center">
                    <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none" />
                    <input
                      id="signup-confirm-password-input"
                      type={showConfirmPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => {
                        setConfirmPassword(e.target.value);
                        if (error) setError(null);
                      }}
                      placeholder="Şifrenizi tekrar girin..."
                      className="w-full min-h-[46px] pl-10 pr-12 rounded-2xl bg-slate-50 dark:bg-[#1B2438] border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-900 dark:text-slate-50 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1428A0]/40 dark:focus:ring-blue-500/40"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword((prev) => !prev)}
                      aria-label={showConfirmPassword ? 'Tekrar şifreyi gizle' : 'Tekrar şifreyi göster'}
                      className="min-w-[42px] min-h-[42px] absolute right-1 flex items-center justify-center rounded-xl text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-100"
                    >
                      {showConfirmPassword ? (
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

                {infoMessage && (
                  <div
                    role="status"
                    className="rounded-2xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 px-3.5 py-2.5 flex items-start gap-2 text-xs font-bold text-emerald-700 dark:text-emerald-300"
                  >
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{infoMessage}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting || googleLoading || signUpCompleted}
                  className="w-full min-h-[48px] rounded-2xl bg-[#1428A0] hover:bg-[#102085] dark:bg-[#2962FF] dark:hover:bg-[#1E54E7] text-white text-sm font-extrabold shadow-md shadow-[#1428A0]/25 active:scale-[0.99] transition-transform disabled:opacity-60"
                >
                  {submitting
                    ? 'Başvuru gönderiliyor...'
                    : signUpCompleted
                      ? 'Başvuru Gönderildi'
                      : 'Başvuru Oluştur'}
                </button>
              </form>
            </>
          )}

          {mode === 'forgot' && onForgotPassword && (
            <>
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => switchMode('signin')}
                  className="inline-flex items-center gap-1 text-xs font-extrabold text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Giriş ekranına dön</span>
                </button>
                <h2 className="text-base font-extrabold text-slate-900 dark:text-slate-50">
                  Şifremi Unuttum
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Kayıtlı e-posta adresinizi girin, şifre yenileme bağlantısını gönderelim.
                </p>
              </div>

              <form onSubmit={(e) => void handleForgotSubmit(e)} className="space-y-3.5">
                <div>
                  <label
                    htmlFor="forgot-email-input"
                    className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    E-posta Adresi
                  </label>
                  <div className="relative flex items-center">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none" />
                    <input
                      id="forgot-email-input"
                      type="email"
                      inputMode="email"
                      autoCapitalize="none"
                      autoCorrect="off"
                      autoComplete="email"
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        if (error) setError(null);
                      }}
                      placeholder="adiniz@gmail.com"
                      className="w-full min-h-[46px] pl-10 pr-3.5 rounded-2xl bg-slate-50 dark:bg-[#1B2438] border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-900 dark:text-slate-50 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1428A0]/40 dark:focus:ring-blue-500/40"
                    />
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

                {infoMessage && (
                  <div
                    role="status"
                    className="rounded-2xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 px-3.5 py-2.5 flex items-start gap-2 text-xs font-bold text-emerald-700 dark:text-emerald-300"
                  >
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{infoMessage}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting || forgotSent}
                  className="w-full min-h-[48px] rounded-2xl bg-[#1428A0] hover:bg-[#102085] dark:bg-[#2962FF] dark:hover:bg-[#1E54E7] text-white text-sm font-extrabold shadow-md shadow-[#1428A0]/25 active:scale-[0.99] transition-transform disabled:opacity-60"
                >
                  {submitting
                    ? 'Gönderiliyor...'
                    : forgotSent
                      ? 'Bağlantı Gönderildi'
                      : 'Sıfırlama Bağlantısı Gönder'}
                </button>
              </form>
            </>
          )}

          <div className="pt-3.5 border-t border-slate-200/70 dark:border-slate-800 flex items-start gap-2 text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
            <Lock className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            <span>
              {mode === 'signup'
                ? 'Yeni hesaplar güvenlik gereği süper admin onayına kadar stok verilerini göremez.'
                : mode === 'forgot'
                  ? 'Eski mağaza hesaplarına (@teknosa.app) şifre sıfırlama e-postası gönderilemez.'
                  : 'Mevcut @teknosa.app hesaplarınız ve yeni onaylı e-posta/Google hesaplarınız güvenle çalışır.'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
