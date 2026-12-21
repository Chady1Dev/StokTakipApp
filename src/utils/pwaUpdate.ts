export const APP_BUILD_ID =
  typeof __APP_BUILD_ID__ !== 'undefined' && __APP_BUILD_ID__ ? __APP_BUILD_ID__ : 'dev';

export const SW_RELOAD_GUARD_KEY = 'stok_sw_reloaded_at_v1';
export const RELOADED_BUILD_ID_KEY = 'stok_reloaded_build_id_v1';
export const HTML_CACHE_NAME = 'html-pages-v1';

const AUTO_CHECK_THROTTLE_MS = 15_000;
const RELOAD_COOLDOWN_MS = 5_000;

export function formatBuildLabel(buildId: string): string {
  if (!buildId || buildId === 'dev') {
    return 'Geliştirme';
  }
  const date = new Date(buildId);
  if (Number.isNaN(date.getTime())) {
    return buildId;
  }
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${day}.${month} ${hours}:${minutes}`;
}

function isUserTyping(): boolean {
  if (typeof document === 'undefined') {
    return false;
  }
  const active = document.activeElement;
  if (!active) {
    return false;
  }
  const tag = active.tagName?.toUpperCase();
  if (tag === 'INPUT' || tag === 'TEXTAREA') {
    return true;
  }
  return active instanceof HTMLElement && active.isContentEditable;
}

function readSessionValue(key: string): string | null {
  try {
    return typeof sessionStorage !== 'undefined' ? sessionStorage.getItem(key) : null;
  } catch {
    return null;
  }
}

function writeSessionValue(key: string, value: string): void {
  try {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.setItem(key, value);
    }
  } catch {
    // sessionStorage kısıtlı olabilir.
  }
}

function removeSessionValue(key: string): void {
  try {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.removeItem(key);
    }
  } catch {
    // sessionStorage kısıtlı olabilir.
  }
}

async function clearHtmlPagesCache(): Promise<void> {
  if (typeof caches === 'undefined') {
    return;
  }
  try {
    await caches.delete(HTML_CACHE_NAME);
  } catch {
    // Cache Storage erişilemiyor olabilir.
  }
}

async function fetchRemoteBuildId(): Promise<string | null> {
  if (typeof fetch !== 'function') {
    return null;
  }
  try {
    const res = await fetch(`/version.json?t=${Date.now()}`, {
      cache: 'no-store',
      headers: { 'Cache-Control': 'no-cache' },
    });
    if (!res.ok) {
      return null;
    }
    const data = (await res.json()) as { buildId?: unknown };
    return typeof data?.buildId === 'string' && data.buildId.trim() ? data.buildId.trim() : null;
  } catch {
    return null;
  }
}

function canTriggerReloadNow(): boolean {
  const last = Number(readSessionValue(SW_RELOAD_GUARD_KEY) ?? '0');
  if (Number.isFinite(last) && last > 0 && Date.now() - last < RELOAD_COOLDOWN_MS) {
    return false;
  }
  return true;
}

function triggerReloadOnce(targetBuildId?: string): boolean {
  if (!canTriggerReloadNow()) {
    return false;
  }
  if (targetBuildId) {
    writeSessionValue(RELOADED_BUILD_ID_KEY, targetBuildId);
  }
  writeSessionValue(SW_RELOAD_GUARD_KEY, String(Date.now()));
  window.location.reload();
  return true;
}

async function getSwRegistration(): Promise<ServiceWorkerRegistration | null> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return null;
  }
  try {
    return (await navigator.serviceWorker.getRegistration()) ?? null;
  } catch {
    return null;
  }
}

export interface PwaAutoRefreshOptions {
  currentBuildId?: string;
  forceProd?: boolean;
}

export function initPwaAutoRefresh(options: PwaAutoRefreshOptions = {}): () => void {
  const isProd = options.forceProd ?? import.meta.env.PROD;
  const currentBuildId = options.currentBuildId ?? APP_BUILD_ID;

  if (!isProd || typeof window === 'undefined') {
    return () => undefined;
  }

  let hasExistingController =
    'serviceWorker' in navigator && Boolean(navigator.serviceWorker.controller);
  let reloaded = false;
  let lastCheckAt = 0;

  const checkForUpdate = async (force = false): Promise<void> => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return;
    }
    const now = Date.now();
    if (!force && now - lastCheckAt < AUTO_CHECK_THROTTLE_MS) {
      return;
    }
    lastCheckAt = now;

    const reg = await getSwRegistration();
    if (reg?.active) {
      hasExistingController = true;
    }
    if (reg) {
      void reg.update().catch(() => undefined);
    }

    const remoteBuildId = await fetchRemoteBuildId();
    if (
      remoteBuildId &&
      remoteBuildId !== currentBuildId &&
      readSessionValue(RELOADED_BUILD_ID_KEY) !== remoteBuildId &&
      !isUserTyping() &&
      !reloaded
    ) {
      await clearHtmlPagesCache();
      if (triggerReloadOnce(remoteBuildId)) {
        reloaded = true;
      }
    }
  };

  const handleControllerChange = () => {
    if (!hasExistingController || reloaded || isUserTyping()) {
      return;
    }
    if (triggerReloadOnce()) {
      reloaded = true;
    }
  };

  const handleVisibilityChange = () => {
    if (document.visibilityState === 'visible') {
      void checkForUpdate(false);
    }
  };

  const handlePageShow = () => {
    void checkForUpdate(false);
  };

  const handleOnline = () => {
    void checkForUpdate(false);
  };

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('controllerchange', handleControllerChange);
    navigator.serviceWorker
      .register('/sw.js', { scope: '/', updateViaCache: 'none' })
      .then((reg) => {
        if (reg.active) {
          hasExistingController = true;
        }
        return checkForUpdate(true);
      })
      .catch(() => {
        void checkForUpdate(true);
      });
  } else {
    void checkForUpdate(true);
  }

  document.addEventListener('visibilitychange', handleVisibilityChange);
  window.addEventListener('pageshow', handlePageShow);
  window.addEventListener('online', handleOnline);

  return () => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.removeEventListener('controllerchange', handleControllerChange);
    }
    document.removeEventListener('visibilitychange', handleVisibilityChange);
    window.removeEventListener('pageshow', handlePageShow);
    window.removeEventListener('online', handleOnline);
  };
}

export async function forceCheckAppUpdate(
  currentBuildId: string = APP_BUILD_ID
): Promise<'updating' | 'up-to-date' | 'offline'> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return 'offline';
  }

  removeSessionValue(RELOADED_BUILD_ID_KEY);
  removeSessionValue(SW_RELOAD_GUARD_KEY);

  const reg = await getSwRegistration();
  if (reg) {
    try {
      await reg.update();
    } catch {
      // Ağ veya SW hatasında version.json kontrolü devam eder.
    }
  }

  const remoteBuildId = await fetchRemoteBuildId();
  const hasNewBuild = Boolean(remoteBuildId && remoteBuildId !== currentBuildId);
  const hasPendingSw = Boolean(reg?.waiting || reg?.installing);

  if (hasNewBuild || hasPendingSw) {
    await clearHtmlPagesCache();
    triggerReloadOnce(remoteBuildId ?? undefined);
    return 'updating';
  }

  return 'up-to-date';
}
