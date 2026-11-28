import { useCallback, useEffect, useRef, useState } from 'react';
import type { NavTab } from '../components/layout/BottomNav';

export const EXIT_PROMPT_TIMEOUT_MS = 2500;
export const MAX_TAB_HISTORY = 30;

export interface UseBackNavigationOptions {
  enabled: boolean;
  initialTab?: NavTab;
  onCloseActiveOverlay: () => boolean;
}

/**
 * Mobil donanım/tarayıcı geri tuşunu yönetir:
 * 1) Açık modal/sheet varsa ilk önce onu kapatır.
 * 2) Gezilen sekme geçmişinde adım adım geri dönerek ana sayfaya (`stock`) ulaşır.
 * 3) Ana sayfadayken ilk geri basışta çıkış uyarısı gösterir; 2.5 sn içindeki
 *    ikinci geri basışta tarayıcı/PWA çıkışına izin verir.
 */
export function useBackNavigation({
  enabled,
  initialTab = 'stock',
  onCloseActiveOverlay,
}: UseBackNavigationOptions): {
  activeTab: NavTab;
  navigateToTab: (nextTab: NavTab) => void;
  exitPromptVisible: boolean;
} {
  const [activeTab, setActiveTab] = useState<NavTab>(initialTab);
  const [exitPromptVisible, setExitPromptVisible] = useState(false);

  const activeTabRef = useRef<NavTab>(initialTab);
  const tabHistoryRef = useRef<NavTab[]>([initialTab]);
  const onCloseActiveOverlayRef = useRef(onCloseActiveOverlay);
  const exitTimerRef = useRef<number | null>(null);
  const isAtExitBaseRef = useRef(false);

  onCloseActiveOverlayRef.current = onCloseActiveOverlay;

  const clearExitTimer = useCallback(() => {
    if (exitTimerRef.current !== null && typeof window !== 'undefined') {
      window.clearTimeout(exitTimerRef.current);
      exitTimerRef.current = null;
    }
    setExitPromptVisible(false);
  }, []);

  useEffect(() => {
    if (!enabled || typeof window === 'undefined') {
      return;
    }

    activeTabRef.current = initialTab;
    tabHistoryRef.current = [initialTab];
    isAtExitBaseRef.current = false;

    window.history.replaceState({ stokAppNav: 'exit-base' }, '');
    window.history.pushState({ stokAppNav: 'root-guard' }, '');

    const handlePopState = () => {
      if (onCloseActiveOverlayRef.current()) {
        const nextState =
          tabHistoryRef.current.length > 1
            ? { stokAppNav: 'tab', tab: activeTabRef.current }
            : { stokAppNav: 'root-guard' };
        window.history.pushState(nextState, '');
        isAtExitBaseRef.current = false;
        return;
      }

      if (tabHistoryRef.current.length > 1) {
        clearExitTimer();
        tabHistoryRef.current = tabHistoryRef.current.slice(0, -1);
        const prevTab = tabHistoryRef.current[tabHistoryRef.current.length - 1];
        activeTabRef.current = prevTab;
        setActiveTab(prevTab);
        isAtExitBaseRef.current = false;
        return;
      }

      if (activeTabRef.current !== 'stock') {
        clearExitTimer();
        tabHistoryRef.current = ['stock'];
        activeTabRef.current = 'stock';
        setActiveTab('stock');
        window.history.pushState({ stokAppNav: 'root-guard' }, '');
        isAtExitBaseRef.current = false;
        return;
      }

      if (exitTimerRef.current !== null) {
        window.clearTimeout(exitTimerRef.current);
        exitTimerRef.current = null;
      }
      isAtExitBaseRef.current = true;
      setExitPromptVisible(true);

      exitTimerRef.current = window.setTimeout(() => {
        exitTimerRef.current = null;
        setExitPromptVisible(false);
        if (isAtExitBaseRef.current) {
          window.history.pushState({ stokAppNav: 'root-guard' }, '');
          isAtExitBaseRef.current = false;
        }
      }, EXIT_PROMPT_TIMEOUT_MS);
    };

    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
      clearExitTimer();
    };
  }, [enabled, initialTab, clearExitTimer]);

  const navigateToTab = useCallback(
    (nextTab: NavTab) => {
      if (nextTab === activeTabRef.current) {
        return;
      }
      clearExitTimer();

      if (typeof window !== 'undefined' && isAtExitBaseRef.current) {
        window.history.pushState({ stokAppNav: 'root-guard' }, '');
        isAtExitBaseRef.current = false;
      }

      const nextHistory = [...tabHistoryRef.current, nextTab];
      if (nextHistory.length > MAX_TAB_HISTORY) {
        tabHistoryRef.current = [
          nextHistory[0],
          ...nextHistory.slice(nextHistory.length - (MAX_TAB_HISTORY - 1)),
        ];
      } else {
        tabHistoryRef.current = nextHistory;
      }

      activeTabRef.current = nextTab;
      setActiveTab(nextTab);

      if (typeof window !== 'undefined') {
        window.history.pushState({ stokAppNav: 'tab', tab: nextTab }, '');
      }
    },
    [clearExitTimer]
  );

  return {
    activeTab,
    navigateToTab,
    exitPromptVisible,
  };
}
