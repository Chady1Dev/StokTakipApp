import { useEffect, useState } from 'react';
import { Check, TrendingUp } from 'lucide-react';
import type { CategoryCommissionSummary } from '../../utils/commissionEngine';
import {
  formatPerDay,
  getMonthDaysLeft,
  getTargetPace,
  type TargetPace,
} from '../../utils/targetPace';

/** Uygulama gece açık kalsa da kalan gün sayısı yeni güne geçer. */
function useToday(): Date {
  const [today, setToday] = useState(() => new Date());

  useEffect(() => {
    const refresh = () => {
      const now = new Date();
      setToday((prev) => (prev.toDateString() === now.toDateString() ? prev : now));
    };
    const timer = window.setInterval(refresh, 60_000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);

  return today;
}

interface TargetPaceCardProps {
  monthKey: string;
  flagship: CategoryCommissionSummary;
  mass: CategoryCommissionSummary;
}

export function TargetPaceCard({ monthKey, flagship, mass }: TargetPaceCardProps) {
  const today = useToday();
  const monthDays = getMonthDaysLeft(monthKey, today);
  if (!monthDays) {
    return null;
  }

  const { daysLeft, isFutureMonth } = monthDays;
  const paces = [flagship, mass]
    .map((summary) => getTargetPace(summary, daysLeft))
    .filter((pace): pace is TargetPace => pace !== null);
  if (paces.length === 0) {
    return null;
  }

  const isLastDay = daysLeft === 0;
  const allCompleted = paces.every((pace) => pace.isCompleted);
  const title = isFutureMonth
    ? `Bu ay ${daysLeft} gün sürüyor`
    : isLastDay
      ? 'Bugün ayın son günü'
      : `Ay sonuna ${daysLeft} gün kaldı`;
  const message = allCompleted
    ? 'Tüm hedefler tamam, elinize sağlık!'
    : isLastDay
      ? 'Son bir gayret, hedef için bugün:'
      : 'Bu tempoyu tutturun, hedef sizin!';

  return (
    <section
      aria-label="Hedef temposu"
      className="rounded-3xl bg-blue-50/80 dark:bg-blue-500/10 border border-blue-200/80 dark:border-blue-500/25 px-4 py-3 space-y-2"
    >
      <div className="flex items-center gap-2.5">
        <span className="w-8 h-8 rounded-xl bg-[#1428A0] dark:bg-[#2962FF] text-white flex items-center justify-center shrink-0">
          <TrendingUp className="w-4 h-4" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="text-xs font-extrabold text-[#1428A0] dark:text-blue-200 tabular-nums">
            {title}
          </p>
          <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">{message}</p>
        </div>
      </div>

      <ul className="space-y-1.5">
        {paces.map((pace) => (
          <li
            key={pace.label}
            className="flex items-center justify-between gap-2 text-[11px] font-bold text-slate-700 dark:text-slate-200 tabular-nums"
          >
            <span className="min-w-0">
              <span className="font-extrabold text-slate-900 dark:text-slate-50">{pace.label}</span>{' '}
              {pace.isCompleted
                ? `%${pace.tierPercent} hedefi`
                : `%${pace.tierPercent} için ${pace.remaining} satış`}
            </span>
            {pace.isCompleted ? (
              <span className="shrink-0 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300 font-extrabold">
                <Check className="w-3 h-3" aria-hidden="true" />
                Tamamlandı
              </span>
            ) : (
              <span className="shrink-0 px-2.5 py-0.5 rounded-full bg-white dark:bg-[#131A2A] border border-blue-200/80 dark:border-blue-500/30 text-[#1428A0] dark:text-blue-200 font-extrabold">
                {isLastDay ? 'Bugün' : 'Günde'} {formatPerDay(pace.perDay)} adet
              </span>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
