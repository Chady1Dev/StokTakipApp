import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TargetPaceCard } from '../components/targets/TargetPaceCard';
import type { StockMovement } from '../types/inventory';
import { calculateMonthlyCommission } from '../utils/commissionEngine';
import { getMonthDaysLeft } from '../utils/targetPace';

const TIERS = { '80': 70, '90': 85, '100': 100 };

function sale(id: string, modelSnapshot: string, qty: number): StockMovement {
  return {
    id,
    storeCode: 'TEST',
    variantId: id,
    modelSnapshot,
    storageSnapshot: '256 GB',
    colorSnapshot: 'Siyah',
    type: 'sale',
    delta: -qty,
    prevQty: qty,
    newQty: 0,
    staffName: 'Sefa',
    createdAt: '2026-12-10T10:00:00.000Z',
  };
}

function card(
  monthKey: string,
  { flagshipTarget = 178, massTarget = 205, flagshipSold = 104, massSold = 145 } = {}
) {
  const report = calculateMonthlyCommission(
    [sale('f', 'Galaxy S26 Ultra', flagshipSold), sale('m', 'Galaxy A57 5G', massSold)],
    { flagshipTarget, massTarget, tierPercentages: { FLAGSHIP: TIERS, MASS: TIERS } }
  );
  return <TargetPaceCard monthKey={monthKey} flagship={report.flagship} mass={report.mass} />;
}

const rows = () => screen.getAllByRole('listitem').map((li) => li.textContent);

describe('Ay sonuna kalan gün', () => {
  it.each([
    ['2026-12', new Date(2026, 11, 27, 9), 4],
    ['2026-12', new Date(2026, 11, 27, 23, 59), 4],
    ['2026-12', new Date(2026, 11, 31, 12), 0],
    ['2027-02', new Date(2027, 1, 20), 8],
    ['2028-02', new Date(2028, 1, 20), 9],
    ['2027-04', new Date(2027, 3, 1), 29],
  ])('%s ayında %s tarihinde %i gün kalır', (monthKey, today, expected) => {
    expect(getMonthDaysLeft(monthKey, today)).toEqual({ daysLeft: expected, isFutureMonth: false });
  });

  it('gelecek ayda ayın tüm günlerini, geçmiş ayda null verir', () => {
    const today = new Date(2026, 11, 27);
    expect(getMonthDaysLeft('2027-02', today)).toEqual({ daysLeft: 28, isFutureMonth: true });
    expect(getMonthDaysLeft('2026-11', today)).toBeNull();
    expect(getMonthDaysLeft('bozuk', today)).toBeNull();
  });
});

describe('Hedef temposu kartı', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 27, 12));
  });
  afterEach(() => vi.useRealTimers());

  it('kalan satışı kalan güne böler', () => {
    render(card('2026-12'));
    expect(screen.getByText('Ay sonuna 4 gün kaldı')).toBeInTheDocument();
    expect(rows()).toEqual([
      'FLAGSHIP %70 için 21 satışGünde 5,25 adet',
      'MASS %85 için 30 satışGünde 7,5 adet',
    ]);
  });

  it('yeni hedef ve yeni satış gelince kendini günceller', () => {
    const { rerender } = render(card('2026-12'));
    rerender(card('2026-12', { flagshipTarget: 200 }));
    expect(rows()[0]).toBe('FLAGSHIP %70 için 36 satışGünde 9 adet');
    rerender(card('2026-12', { flagshipTarget: 200, flagshipSold: 140 }));
    expect(rows()[0]).toBe('FLAGSHIP %85 için 30 satışGünde 7,5 adet');
  });

  it('gece yarısı geçince kalan gün azalır', () => {
    render(card('2026-12'));
    act(() => {
      vi.advanceTimersByTime(13 * 60 * 60 * 1000);
    });
    expect(screen.getByText('Ay sonuna 3 gün kaldı')).toBeInTheDocument();
    expect(rows()[0]).toBe('FLAGSHIP %70 için 21 satışGünde 7 adet');
  });

  it('ayın son günü kalanın tamamını bugüne yazar', () => {
    vi.setSystemTime(new Date(2026, 11, 31, 12));
    render(card('2026-12'));
    expect(screen.getByText('Bugün ayın son günü')).toBeInTheDocument();
    expect(rows()[0]).toBe('FLAGSHIP %70 için 21 satışBugün 21 adet');
  });

  it('tamamlanan hedefi kutlar, hedefi 0 olan kategoriyi göstermez', () => {
    render(card('2026-12', { flagshipSold: 180, massTarget: 0 }));
    expect(rows()).toEqual(['FLAGSHIP %100 hedefiTamamlandı']);
    expect(screen.getByText('Tüm hedefler tamam, elinize sağlık!')).toBeInTheDocument();
  });

  it('geçmiş ayda görünmez', () => {
    const { container } = render(card('2026-11'));
    expect(container).toBeEmptyDOMElement();
  });
});
