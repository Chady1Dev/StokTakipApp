import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  HTML_CACHE_NAME,
  RELOADED_BUILD_ID_KEY,
  SW_RELOAD_GUARD_KEY,
  forceCheckAppUpdate,
  formatBuildLabel,
  initPwaAutoRefresh,
} from '../utils/pwaUpdate';

describe('pwaUpdate utility', () => {
  const originalFetch = globalThis.fetch;
  const originalLocation = window.location;
  const originalCaches = (globalThis as { caches?: CacheStorage }).caches;
  const originalServiceWorker = navigator.serviceWorker;
  const originalOnLine = navigator.onLine;

  let reloadSpy: ReturnType<typeof vi.fn>;
  let cacheDeleteSpy: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    sessionStorage.clear();
    reloadSpy = vi.fn();
    cacheDeleteSpy = vi.fn().mockResolvedValue(true);

    Object.defineProperty(window, 'location', {
      configurable: true,
      value: {
        ...originalLocation,
        reload: reloadSpy,
      },
    });

    Object.defineProperty(globalThis, 'caches', {
      configurable: true,
      value: { delete: cacheDeleteSpy },
    });

    Object.defineProperty(navigator, 'onLine', {
      configurable: true,
      value: true,
    });

    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: {
        controller: null,
        register: vi.fn().mockResolvedValue({ active: null, update: vi.fn().mockResolvedValue(undefined) }),
        getRegistration: vi.fn().mockResolvedValue(null),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      },
    });
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    Object.defineProperty(window, 'location', { configurable: true, value: originalLocation });
    Object.defineProperty(globalThis, 'caches', { configurable: true, value: originalCaches });
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: originalServiceWorker,
    });
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: originalOnLine });
    vi.restoreAllMocks();
  });

  it('formats build timestamps concisely in Turkish format', () => {
    expect(formatBuildLabel('dev')).toBe('Geliştirme');
    expect(formatBuildLabel('')).toBe('Geliştirme');
    expect(formatBuildLabel('custom-tag')).toBe('custom-tag');
    const sample = new Date(2026, 11, 21, 5, 35, 0).toISOString();
    expect(formatBuildLabel(sample)).toBe('21.12 05:35');
  });

  it('returns offline without fetching or reloading when offline', async () => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: false });
    const fetchSpy = vi.fn();
    globalThis.fetch = fetchSpy as unknown as typeof fetch;

    const result = await forceCheckAppUpdate('build-1');
    expect(result).toBe('offline');
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(reloadSpy).not.toHaveBeenCalled();
  });

  it('returns up-to-date when remote buildId matches current buildId', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ buildId: 'build-1' }),
    }) as unknown as typeof fetch;

    const result = await forceCheckAppUpdate('build-1');
    expect(result).toBe('up-to-date');
    expect(cacheDeleteSpy).not.toHaveBeenCalled();
    expect(reloadSpy).not.toHaveBeenCalled();
  });

  it('clears html cache and reloads when a newer remote buildId is detected', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ buildId: 'build-2' }),
    }) as unknown as typeof fetch;

    const result = await forceCheckAppUpdate('build-1');
    expect(result).toBe('updating');
    expect(cacheDeleteSpy).toHaveBeenCalledWith(HTML_CACHE_NAME);
    expect(sessionStorage.getItem(RELOADED_BUILD_ID_KEY)).toBe('build-2');
    expect(reloadSpy).toHaveBeenCalledTimes(1);
  });

  it('prevents infinite reload loop when buildId was already reloaded in sessionStorage', async () => {
    sessionStorage.setItem(RELOADED_BUILD_ID_KEY, 'build-2');
    sessionStorage.setItem(SW_RELOAD_GUARD_KEY, String(Date.now()));
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ buildId: 'build-2' }),
    }) as unknown as typeof fetch;

    const cleanup = initPwaAutoRefresh({ currentBuildId: 'build-1', forceProd: true });
    await new Promise((r) => setTimeout(r, 20));
    cleanup();

    expect(reloadSpy).not.toHaveBeenCalled();
  });
});
