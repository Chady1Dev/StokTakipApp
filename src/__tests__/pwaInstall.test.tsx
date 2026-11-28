import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PwaInstallPrompt } from '../components/layout/PwaInstallPrompt';
import {
  INSTALL_DISMISS_STORAGE_KEY,
  resetPwaInstallStateForTests,
} from '../utils/pwaInstall';

const originalUserAgentDescriptor = Object.getOwnPropertyDescriptor(Navigator.prototype, 'userAgent');
const originalMatchMedia = window.matchMedia;

function setMockUserAgent(ua: string) {
  Object.defineProperty(navigator, 'userAgent', {
    configurable: true,
    value: ua,
  });
}

function setMockStandalone(standalone: boolean) {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: vi.fn((query: string) => ({
      matches: query.includes('standalone') ? standalone : false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
}

function dispatchBeforeInstallPrompt(outcome: 'accepted' | 'dismissed') {
  const promptMock = vi.fn().mockResolvedValue(undefined);
  const event = new Event('beforeinstallprompt', { cancelable: true }) as Event & {
    platforms: string[];
    userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
    prompt: () => Promise<void>;
  };
  event.platforms = ['web'];
  event.prompt = promptMock;
  event.userChoice = Promise.resolve({ outcome, platform: 'web' });

  act(() => {
    window.dispatchEvent(event);
  });

  return promptMock;
}

describe('PwaInstallPrompt', () => {
  beforeEach(() => {
    localStorage.clear();
    resetPwaInstallStateForTests();
    setMockStandalone(false);
    setMockUserAgent(
      'Mozilla/5.0 (Linux; Android 15; SM-S928B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36'
    );
  });

  afterEach(() => {
    resetPwaInstallStateForTests();
    localStorage.clear();
    if (originalUserAgentDescriptor) {
      Object.defineProperty(navigator, 'userAgent', originalUserAgentDescriptor);
    }
    window.matchMedia = originalMatchMedia;
    vi.restoreAllMocks();
  });

  it('auto-opens install modal on beforeinstallprompt and triggers native prompt on accept', async () => {
    render(<PwaInstallPrompt />);
    const promptMock = dispatchBeforeInstallPrompt('accepted');

    const dialog = await screen.findByRole('dialog', { name: 'Uygulamayı telefona yükle' });
    expect(dialog).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Uygulamayı Yükle' }));

    await waitFor(() => {
      expect(promptMock).toHaveBeenCalledTimes(1);
    });
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Uygulamayı telefona yükle' })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Yükle' })).not.toBeInTheDocument();
    });
  });

  it('hides completely when opened as an installed standalone PWA', () => {
    setMockStandalone(true);
    const { container } = render(<PwaInstallPrompt />);
    expect(container).toBeEmptyDOMElement();
  });

  it('records dismiss count and keeps persistent compact top install bar available', async () => {
    render(<PwaInstallPrompt />);
    const firstPrompt = dispatchBeforeInstallPrompt('dismissed');

    expect(
      await screen.findByRole('dialog', { name: 'Uygulamayı telefona yükle' })
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Şimdi Değil' }));

    expect(screen.queryByRole('dialog', { name: 'Uygulamayı telefona yükle' })).not.toBeInTheDocument();
    const stored = JSON.parse(localStorage.getItem(INSTALL_DISMISS_STORAGE_KEY) || '{}') as {
      count?: number;
    };
    expect(stored.count).toBe(1);

    const compactBtn = screen.getByRole('button', { name: 'Yükle' });
    expect(compactBtn).toBeInTheDocument();
    fireEvent.click(compactBtn);

    await waitFor(() => {
      expect(firstPrompt).toHaveBeenCalledTimes(1);
    });
  });

  it('shows WhatsApp / in-app browser instructions when opened inside WhatsApp', async () => {
    setMockUserAgent(
      'Mozilla/5.0 (Linux; Android 15; SM-S928B) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/130.0.0.0 Mobile Safari/537.36 WhatsApp/2.24.20'
    );

    render(<PwaInstallPrompt />);

    const dialog = await screen.findByRole('dialog', { name: 'Uygulamayı telefona yükle' });
    expect(dialog.textContent).toContain("Chrome'da aç");
  });
});
