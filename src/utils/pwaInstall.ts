export interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
  prompt(): Promise<void>;
}

export type PwaBrowserKind =
  | 'standalone'
  | 'in_app_browser'
  | 'android_mobile'
  | 'ios_safari'
  | 'desktop';

export interface InstallDismissState {
  count: number;
  lastDismissedAt: number;
}

export const INSTALL_DISMISS_STORAGE_KEY = 'stok_pwa_install_dismiss_v1';
export const MAX_MODAL_REMINDERS = 3;
export const MODAL_COOLDOWN_MS = 2 * 60 * 1000;

let deferredPrompt: BeforeInstallPromptEvent | null = null;
let isInstalled = false;
let captureInitialized = false;
const listeners = new Set<() => void>();

function notifyListeners(): void {
  for (const listener of listeners) {
    listener();
  }
}

function handleBeforeInstallPrompt(e: Event): void {
  const promptEvent = e as BeforeInstallPromptEvent;
  if (typeof promptEvent.preventDefault === 'function') {
    promptEvent.preventDefault();
  }
  deferredPrompt = promptEvent;
  notifyListeners();
}

function handleAppInstalled(): void {
  deferredPrompt = null;
  isInstalled = true;
  notifyListeners();
}

export function initPwaInstallCapture(): void {
  if (captureInitialized || typeof window === 'undefined') {
    return;
  }
  captureInitialized = true;
  window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
  window.addEventListener('appinstalled', handleAppInstalled);
}

export function getDeferredInstallPrompt(): BeforeInstallPromptEvent | null {
  return deferredPrompt;
}

export async function triggerNativeInstallPrompt(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
  if (!deferredPrompt || typeof deferredPrompt.prompt !== 'function') {
    return 'unavailable';
  }
  const activePrompt = deferredPrompt;
  deferredPrompt = null;
  notifyListeners();

  await activePrompt.prompt();
  const choice = await activePrompt.userChoice;
  if (choice.outcome === 'accepted') {
    isInstalled = true;
    notifyListeners();
  }
  return choice.outcome;
}

export function subscribePwaInstall(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function resetPwaInstallStateForTests(): void {
  if (captureInitialized && typeof window !== 'undefined') {
    window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.removeEventListener('appinstalled', handleAppInstalled);
  }
  deferredPrompt = null;
  isInstalled = false;
  captureInitialized = false;
  listeners.clear();
}

export function isStandaloneApp(): boolean {
  if (isInstalled) {
    return true;
  }
  if (typeof window === 'undefined') {
    return false;
  }
  if (typeof window.matchMedia === 'function') {
    if (
      window.matchMedia('(display-mode: standalone)').matches ||
      window.matchMedia('(display-mode: fullscreen)').matches
    ) {
      return true;
    }
  }
  const nav = navigator as Navigator & { standalone?: boolean };
  if (nav.standalone === true) {
    return true;
  }
  if (typeof document !== 'undefined' && document.referrer.startsWith('android-app://')) {
    return true;
  }
  return false;
}

export function detectPwaBrowserKind(
  userAgent: string = typeof navigator !== 'undefined' ? navigator.userAgent : ''
): PwaBrowserKind {
  if (isStandaloneApp()) {
    return 'standalone';
  }
  if (/WhatsApp|FBAN|FBAV|Instagram|Line\/|Twitter|Snapchat|; wv\)/i.test(userAgent)) {
    return 'in_app_browser';
  }
  if (/Android/i.test(userAgent)) {
    return 'android_mobile';
  }
  if (/iPhone|iPad|iPod/i.test(userAgent) && !/CriOS|FxiOS|EdgiOS/i.test(userAgent)) {
    return 'ios_safari';
  }
  return 'desktop';
}

export function readInstallDismissState(): InstallDismissState {
  try {
    const raw = localStorage.getItem(INSTALL_DISMISS_STORAGE_KEY);
    if (!raw) {
      return { count: 0, lastDismissedAt: 0 };
    }
    const parsed = JSON.parse(raw) as Partial<InstallDismissState>;
    const count =
      typeof parsed.count === 'number' && Number.isFinite(parsed.count) && parsed.count >= 0
        ? Math.floor(parsed.count)
        : 0;
    const lastDismissedAt =
      typeof parsed.lastDismissedAt === 'number' &&
      Number.isFinite(parsed.lastDismissedAt) &&
      parsed.lastDismissedAt >= 0
        ? parsed.lastDismissedAt
        : 0;
    return { count, lastDismissedAt };
  } catch {
    return { count: 0, lastDismissedAt: 0 };
  }
}

export function recordInstallDismiss(now: number = Date.now()): InstallDismissState {
  const prev = readInstallDismissState();
  const next: InstallDismissState = {
    count: prev.count + 1,
    lastDismissedAt: now,
  };
  try {
    localStorage.setItem(INSTALL_DISMISS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Depolama erişimi kısıtlı olabilir.
  }
  return next;
}

export function shouldAutoOpenInstallModal(now: number = Date.now()): boolean {
  const { count, lastDismissedAt } = readInstallDismissState();
  if (count >= MAX_MODAL_REMINDERS) {
    return false;
  }
  return lastDismissedAt === 0 || now - lastDismissedAt >= MODAL_COOLDOWN_MS;
}
