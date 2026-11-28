import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';
import { initPwaInstallCapture } from './utils/pwaInstall';

initPwaInstallCapture();

function initPwaAutoRefresh(): void {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return;
  }

  const RELOAD_GUARD_KEY = 'stok_sw_reloaded_at_v1';
  const hadController = Boolean(navigator.serviceWorker.controller);
  let reloaded = false;

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || reloaded) {
      return;
    }
    try {
      const last = Number(sessionStorage.getItem(RELOAD_GUARD_KEY) ?? '0');
      if (Number.isFinite(last) && Date.now() - last < 5000) {
        return;
      }
      sessionStorage.setItem(RELOAD_GUARD_KEY, String(Date.now()));
    } catch {
      // sessionStorage kısıtlı olabilir.
    }
    reloaded = true;
    window.location.reload();
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') {
      return;
    }
    navigator.serviceWorker
      .getRegistration()
      .then((reg) => reg?.update())
      .catch(() => undefined);
  });
}

initPwaAutoRefresh();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
