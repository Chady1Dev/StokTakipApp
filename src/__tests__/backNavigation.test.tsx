import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { EXIT_PROMPT_TIMEOUT_MS } from '../hooks/useBackNavigation';

function triggerBrowserBack() {
  act(() => {
    window.dispatchEvent(new PopStateEvent('popstate'));
  });
}

describe('Instagram-style Back Navigation & StokApp branding', () => {
  beforeEach(() => {
    localStorage.clear();
    window.history.replaceState(null, '', '/');
  });

  afterEach(() => {
    vi.useRealTimers();
    localStorage.clear();
    window.history.replaceState(null, '', '/');
  });

  it('walks back step-by-step through exact visited tab sequence and returns to Stok', () => {
    render(<App />);

    expect(screen.getByText('Toplam Adet')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Hareketler' }));
    expect(screen.getByText('Bugün Sevk')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Ayarlar' }));
    expect(screen.getByText('Aktif Danışman')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Rapor' }));
    expect(
      screen.getByRole('button', { name: /Geriye Dönük Satış & Seri Raporu/i })
    ).toBeInTheDocument();

    // 1. Geri -> Ayarlar
    triggerBrowserBack();
    expect(screen.getByText('Aktif Danışman')).toBeInTheDocument();

    // 2. Geri -> Hareketler
    triggerBrowserBack();
    expect(screen.queryByText('Aktif Danışman')).not.toBeInTheDocument();
    expect(screen.getByText('Bugün Sevk')).toBeInTheDocument();

    // 3. Geri -> Stok (ana sayfa)
    triggerBrowserBack();
    expect(screen.getByText('Toplam Adet')).toBeInTheDocument();
    expect(
      screen.queryByText('Çıkmak için geri tuşuna tekrar dokunun')
    ).not.toBeInTheDocument();
  });

  it('shows double-back exit toast on Stok and re-arms guard after 2.5s timeout', () => {
    vi.useFakeTimers();
    render(<App />);

    expect(screen.getByText('Toplam Adet')).toBeInTheDocument();

    triggerBrowserBack();
    expect(screen.getByText('Çıkmak için geri tuşuna tekrar dokunun')).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(EXIT_PROMPT_TIMEOUT_MS);
    });

    expect(
      screen.queryByText('Çıkmak için geri tuşuna tekrar dokunun')
    ).not.toBeInTheDocument();
    expect(window.history.state).toEqual({ stokAppNav: 'root-guard' });
  });

  it('closes an open modal/sheet first on Back without leaving Stok or showing exit toast', () => {
    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: /^Ekle$/i }));
    expect(screen.getByRole('dialog', { name: 'Yeni varyant ekle' })).toBeInTheDocument();

    triggerBrowserBack();

    expect(screen.queryByRole('dialog', { name: 'Yeni varyant ekle' })).not.toBeInTheDocument();
    expect(screen.getByText('Toplam Adet')).toBeInTheDocument();
    expect(
      screen.queryByText('Çıkmak için geri tuşuna tekrar dokunun')
    ).not.toBeInTheDocument();
  });

  it('clears exit toast immediately if user navigates to another tab and returns cleanly on Back', () => {
    render(<App />);

    triggerBrowserBack();
    expect(screen.getByText('Çıkmak için geri tuşuna tekrar dokunun')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Ayarlar' }));
    expect(
      screen.queryByText('Çıkmak için geri tuşuna tekrar dokunun')
    ).not.toBeInTheDocument();
    expect(screen.getByText('Aktif Danışman')).toBeInTheDocument();

    triggerBrowserBack();
    expect(screen.getByText('Toplam Adet')).toBeInTheDocument();
  });
});
