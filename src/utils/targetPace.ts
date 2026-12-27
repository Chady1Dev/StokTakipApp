import type { CategoryCommissionSummary } from './commissionEngine';

export interface MonthDaysLeft {
  /** Bugün hariç ay sonuna kalan gün; gelecek aylarda ayın tüm günleri. */
  daysLeft: number;
  isFutureMonth: boolean;
}

/** Ayın 27'sinde 31 çeken ay için 4 döner. Geçmiş veya geçersiz ay için null. */
export function getMonthDaysLeft(monthKey: string, today: Date): MonthDaysLeft | null {
  const match = monthKey.match(/^(\d{4})-(\d{2})$/);
  if (!match) {
    return null;
  }
  const year = Number.parseInt(match[1], 10);
  const month = Number.parseInt(match[2], 10);
  if (month < 1 || month > 12) {
    return null;
  }

  const daysInMonth = new Date(year, month, 0).getDate();
  const monthDiff = (year - today.getFullYear()) * 12 + (month - 1 - today.getMonth());
  if (monthDiff < 0) {
    return null;
  }
  return monthDiff > 0
    ? { daysLeft: daysInMonth, isFutureMonth: true }
    : { daysLeft: daysInMonth - today.getDate(), isFutureMonth: false };
}

export interface TargetPace {
  label: string;
  isCompleted: boolean;
  /** Sıradaki barajın yüzdesi (ör. 70); hedef tamamlandıysa son dilim. */
  tierPercent: number;
  remaining: number;
  /** Ayın son günü kalan adedin tamamı bugüne düşer. */
  perDay: number;
}

/** Hedefi 0 olan kategori için null döner. */
export function getTargetPace(
  summary: CategoryCommissionSummary,
  daysLeft: number
): TargetPace | null {
  if (summary.target <= 0) {
    return null;
  }
  const remaining = summary.remainingToNextTier;
  return {
    label: summary.label,
    isCompleted: summary.nextTier === null,
    tierPercent: summary.tierPercentages[summary.nextTier ?? '100'],
    remaining,
    perDay: remaining / Math.max(1, daysLeft),
  };
}

export function formatPerDay(perDay: number): string {
  return perDay.toLocaleString('tr-TR', { maximumFractionDigits: 2 });
}
