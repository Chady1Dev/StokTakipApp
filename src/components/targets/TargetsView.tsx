import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Award,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Cloud,
  HardDrive,
  Info,
  Loader2,
  Pencil,
  RotateCcw,
  SlidersHorizontal,
  Target,
  Truck,
} from 'lucide-react';
import {
  ACTIVE_COMMISSION_SEGMENTS,
  areCommissionRatesEqual,
  areCommissionTiersEqual,
  COMMISSION_TIER_KEYS,
  DEFAULT_COMMISSION_RATES,
  DEFAULT_COMMISSION_TIERS_BY_CATEGORY,
  DEFAULT_FLAGSHIP_TARGET,
  DEFAULT_MASS_TARGET,
  sanitizeCommissionRates,
  sanitizeCommissionTiersByCategory,
  type ActiveCommissionCategory,
  type ActiveCommissionSegment,
  type CommissionRatesBySegment,
  type CommissionTierKey,
  type CommissionTierPercentages,
  type CommissionTiersByCategory,
} from '../../data/commissionConfig';
import { useInventory } from '../../store/InventoryContext';
import type { StockMovement } from '../../types/inventory';
import {
  calculateMonthlyCommission,
  type CategoryCommissionSummary,
} from '../../utils/commissionEngine';
import { formatTryPrice } from '../../utils/priceUtils';
import { sanitizeNonNegativeInt } from '../../utils/validation';
import { TargetPaceCard } from './TargetPaceCard';

type RateDraftMap = Record<ActiveCommissionSegment, Record<CommissionTierKey, string>>;
type TierDraftMap = Record<ActiveCommissionCategory, Record<CommissionTierKey, string>>;

function ratesToDrafts(rates: CommissionRatesBySegment): RateDraftMap {
  const drafts = {} as RateDraftMap;
  for (const cfg of ACTIVE_COMMISSION_SEGMENTS) {
    drafts[cfg.segment] = {
      '80': String(rates[cfg.segment]['80']),
      '90': String(rates[cfg.segment]['90']),
      '100': String(rates[cfg.segment]['100']),
    };
  }
  return drafts;
}

function tiersToDrafts(tiers: CommissionTiersByCategory): TierDraftMap {
  return {
    FLAGSHIP: {
      '80': String(tiers.FLAGSHIP['80']),
      '90': String(tiers.FLAGSHIP['90']),
      '100': String(tiers.FLAGSHIP['100']),
    },
    MASS: {
      '80': String(tiers.MASS['80']),
      '90': String(tiers.MASS['90']),
      '100': String(tiers.MASS['100']),
    },
  };
}

function getCurrentMonthKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

function shiftMonthKey(monthKey: string, deltaMonths: number): string {
  const match = monthKey.match(/^(\d{4})-(\d{2})$/);
  const year = match ? Number.parseInt(match[1], 10) : new Date().getFullYear();
  const monthIdx = match ? Number.parseInt(match[2], 10) - 1 : new Date().getMonth();
  const d = new Date(year, monthIdx + deltaMonths, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function getMonthBounds(monthKey: string): { start: Date; end: Date; label: string } {
  const match = monthKey.match(/^(\d{4})-(\d{2})$/);
  const year = match ? Number.parseInt(match[1], 10) : new Date().getFullYear();
  const monthIdx = match ? Number.parseInt(match[2], 10) - 1 : new Date().getMonth();
  const start = new Date(year, monthIdx, 1, 0, 0, 0, 0);
  const end = new Date(year, monthIdx + 1, 0, 23, 59, 59, 999);
  const rawLabel = start.toLocaleDateString('tr-TR', { month: 'long', year: 'numeric' });
  const label = rawLabel.charAt(0).toLocaleUpperCase('tr-TR') + rawLabel.slice(1);
  return { start, end, label };
}

function getTierBadgeMeta(
  activeTier: CategoryCommissionSummary['activeTier'],
  tierPercentages: CommissionTierPercentages
): {
  label: string;
  classes: string;
} {
  if (activeTier === '100') {
    return {
      label: `%${tierPercentages['100']} Tamamlandı`,
      classes:
        'bg-gradient-to-r from-emerald-500 to-green-500 text-white shadow-sm shadow-emerald-500/30',
    };
  }
  if (activeTier === '90') {
    return {
      label: `%${tierPercentages['90']} Aktif`,
      classes: 'bg-emerald-500 text-white shadow-xs shadow-emerald-500/25',
    };
  }
  if (activeTier === '80') {
    return {
      label: `%${tierPercentages['80']} Aktif`,
      classes:
        'bg-emerald-100 text-emerald-700 border border-emerald-200 dark:bg-emerald-500/20 dark:text-emerald-300 dark:border-emerald-500/30',
    };
  }
  return {
    label: 'Baraj Altı',
    classes:
      'bg-rose-100 text-rose-700 border border-rose-200 dark:bg-rose-500/20 dark:text-rose-300 dark:border-rose-500/30',
  };
}

interface CategoryTargetCardProps {
  summary: CategoryCommissionSummary;
  accent: 'flagship' | 'mass';
  expandedSegments: Record<string, boolean>;
  onToggleSegment: (segmentName: string) => void;
}

function CategoryTargetCard({
  summary,
  accent,
  expandedSegments,
  onToggleSegment,
}: CategoryTargetCardProps) {
  const tierMeta = getTierBadgeMeta(summary.activeTier, summary.tierPercentages);
  const maxBarPercent = Math.max(100, summary.tierPercentages['100']);
  const clampedPercent = Math.min(100, Math.max(0, (summary.progressPercent / maxBarPercent) * 100));
  const marker1Left = `${Math.min(100, Math.max(0, (summary.tierPercentages['80'] / maxBarPercent) * 100))}%`;
  const marker2Left = `${Math.min(100, Math.max(0, (summary.tierPercentages['90'] / maxBarPercent) * 100))}%`;
  const barFillClass =
    summary.activeTier === '100'
      ? 'bg-emerald-500'
      : summary.activeTier === '90' || summary.activeTier === '80'
        ? accent === 'flagship'
          ? 'bg-[#1428A0] dark:bg-[#2962FF]'
          : 'bg-teal-600 dark:bg-teal-400'
        : 'bg-amber-500';

  const statusText =
    summary.nextTier !== null
      ? `%${summary.tierPercentages[summary.nextTier]} barajına ${summary.remainingToNextTier} adet kaldı`
      : `%${summary.tierPercentages['100']} hedefi tamamlandı!`;

  return (
    <section className="rounded-3xl bg-white dark:bg-[#131A2A] border border-slate-200/80 dark:border-slate-800 p-4 shadow-[0_2px_10px_-3px_rgba(15,23,42,0.06)] space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="text-sm font-extrabold tracking-tight text-slate-900 dark:text-slate-50">
              {summary.label}
            </h3>
            <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold ${tierMeta.classes}`}>
              {tierMeta.label}
            </span>
          </div>
          <p className="mt-0.5 text-xs font-bold text-slate-600 dark:text-slate-300 tabular-nums">
            {summary.netSold} / {summary.target} adet{' '}
            <span className="text-slate-400 dark:text-slate-500">(%{summary.progressPercent})</span>
          </p>
        </div>

        <div className="text-right shrink-0">
          <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">
            Kategori Primi
          </p>
          <p className="text-base font-extrabold text-emerald-700 dark:text-emerald-300 tabular-nums">
            {formatTryPrice(summary.earnedCommission)}
          </p>
        </div>
      </div>

      {/* İlerleme Çubuğu + Dinamik Dilim İşaretçileri */}
      <div className="space-y-1.5">
        <div className="relative h-3 w-full rounded-full bg-slate-100 dark:bg-[#1B2438] overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-300 ${barFillClass}`}
            style={{ width: `${clampedPercent}%` }}
          />
          <span
            aria-hidden="true"
            className="absolute top-0 bottom-0 w-0.5 bg-white/80 dark:bg-slate-900/70"
            style={{ left: marker1Left }}
          />
          <span
            aria-hidden="true"
            className="absolute top-0 bottom-0 w-0.5 bg-white/80 dark:bg-slate-900/70"
            style={{ left: marker2Left }}
          />
        </div>

        <div className="flex items-center justify-between gap-2 text-[10px] font-bold text-slate-500 dark:text-slate-400 tabular-nums">
          <span className="text-slate-700 dark:text-slate-200">{statusText}</span>
          <span className="shrink-0">
            %{summary.tierPercentages['80']}: {summary.threshold80} • %
            {summary.tierPercentages['90']}: {summary.threshold90} • %
            {summary.tierPercentages['100']}: {summary.threshold100}
          </span>
        </div>
      </div>

      {/* Segment Kırılımı */}
      <div className="space-y-2">
        {summary.segments.map((seg) => {
          const isOpen = Boolean(expandedSegments[seg.segment]);
          return (
            <div
              key={seg.segment}
              className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-[#1B2438]/55 overflow-hidden"
            >
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => onToggleSegment(seg.segment)}
                className="w-full px-3.5 py-2.5 text-left hover:bg-slate-100/70 dark:hover:bg-slate-800/45 transition-colors"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-extrabold text-slate-900 dark:text-slate-50">
                        {seg.segment}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-white dark:bg-[#131A2A] border border-slate-200/80 dark:border-slate-700 text-[10px] font-extrabold text-slate-700 dark:text-slate-200 tabular-nums">
                        {seg.netSold} adet
                      </span>
                    </div>

                    <div className="mt-1 flex items-center gap-1.5 text-[10px] font-bold tabular-nums">
                      {(['80', '90', '100'] as const).map((tierKey) => {
                        const isActiveTier = summary.activeTier === tierKey;
                        return (
                          <span
                            key={tierKey}
                            className={`px-1.5 py-0.5 rounded-md ${
                              isActiveTier
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/25 dark:text-emerald-200 ring-1 ring-emerald-300/80 dark:ring-emerald-500/40'
                                : 'text-slate-500 dark:text-slate-400'
                            }`}
                          >
                            %{summary.tierPercentages[tierKey]}: ₺{seg.ratesByTier[tierKey]}
                          </span>
                        );
                      })}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-xs font-extrabold text-slate-900 dark:text-slate-50 tabular-nums">
                      {formatTryPrice(seg.earnedCommission)}
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-slate-400 transition-transform ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </div>
                </div>
              </button>

              {isOpen && (
                <div className="border-t border-slate-200/70 dark:border-slate-800 bg-white dark:bg-[#131A2A] px-3.5 py-2.5 space-y-1.5">
                  {seg.modelBreakdown.length > 0 ? (
                    seg.modelBreakdown.map((item) => (
                      <div
                        key={item.model}
                        className="flex items-center justify-between gap-2 text-[11px]"
                      >
                        <span className="font-semibold text-slate-700 dark:text-slate-200 truncate">
                          {item.model}
                        </span>
                        <span className="font-extrabold text-slate-900 dark:text-slate-50 tabular-nums shrink-0">
                          {item.netSold} adet
                        </span>
                      </div>
                    ))
                  ) : (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Bu segmentte henüz satış kaydı yok ({seg.models.join(', ')}).
                    </p>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

export function TargetsView() {
  const { movements, fetchMovementsInRange, getMonthlyTarget, saveMonthlyTarget } =
    useInventory();

  const [monthKey, setMonthKey] = useState<string>(getCurrentMonthKey);
  const [loadedMonth, setLoadedMonth] = useState<{ key: string; movements: StockMovement[] }>({
    key: '',
    movements: [],
  });
  const loadSeqRef = useRef(0);
  const [source, setSource] = useState<'cloud' | 'local'>('local');
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [isEditingTargets, setIsEditingTargets] = useState(false);
  const [flagshipInput, setFlagshipInput] = useState(String(DEFAULT_FLAGSHIP_TARGET));
  const [massInput, setMassInput] = useState(String(DEFAULT_MASS_TARGET));
  const [isSavingTargets, setIsSavingTargets] = useState(false);
  const [targetFeedback, setTargetFeedback] = useState<{ ok: boolean; message: string } | null>(
    null
  );

  const [expandedSegments, setExpandedSegments] = useState<Record<string, boolean>>({});
  const [rateTableOpen, setRateTableOpen] = useState(false);

  const activeTarget = getMonthlyTarget(monthKey);
  const monthInfo = useMemo(() => getMonthBounds(monthKey), [monthKey]);
  const savedRates = useMemo(
    () => sanitizeCommissionRates(activeTarget.commissionRates),
    [activeTarget.commissionRates]
  );
  const savedTierPercentages = useMemo(
    () => sanitizeCommissionTiersByCategory(activeTarget.tierPercentages),
    [activeTarget.tierPercentages]
  );

  const [isEditingRates, setIsEditingRates] = useState(false);
  const [rateDrafts, setRateDrafts] = useState<RateDraftMap>(() => ratesToDrafts(savedRates));
  const [tierDrafts, setTierDrafts] = useState<TierDraftMap>(() =>
    tiersToDrafts(savedTierPercentages)
  );
  const [isSavingRates, setIsSavingRates] = useState(false);
  const [rateFeedback, setRateFeedback] = useState<{ ok: boolean; message: string } | null>(null);

  useEffect(() => {
    setFlagshipInput(String(activeTarget.flagshipTarget));
    setMassInput(String(activeTarget.massTarget));
  }, [activeTarget.monthKey, activeTarget.flagshipTarget, activeTarget.massTarget]);

  useEffect(() => {
    setRateDrafts(ratesToDrafts(savedRates));
  }, [activeTarget.monthKey, savedRates]);

  useEffect(() => {
    setTierDrafts(tiersToDrafts(savedTierPercentages));
  }, [activeTarget.monthKey, savedTierPercentages]);

  useEffect(() => {
    setIsEditingRates(false);
    setRateFeedback(null);
  }, [monthKey]);

  const liveEffectiveRates = useMemo<CommissionRatesBySegment>(() => {
    if (!isEditingRates) {
      return savedRates;
    }
    const next = {} as CommissionRatesBySegment;
    for (const cfg of ACTIVE_COMMISSION_SEGMENTS) {
      const segDraft = rateDrafts[cfg.segment];
      next[cfg.segment] = {
        '80': (() => {
          const raw = segDraft['80'].trim();
          if (raw === '') return 0;
          return /^\d+$/.test(raw) ? Number.parseInt(raw, 10) : savedRates[cfg.segment]['80'];
        })(),
        '90': (() => {
          const raw = segDraft['90'].trim();
          if (raw === '') return 0;
          return /^\d+$/.test(raw) ? Number.parseInt(raw, 10) : savedRates[cfg.segment]['90'];
        })(),
        '100': (() => {
          const raw = segDraft['100'].trim();
          if (raw === '') return 0;
          return /^\d+$/.test(raw) ? Number.parseInt(raw, 10) : savedRates[cfg.segment]['100'];
        })(),
      };
    }
    return next;
  }, [isEditingRates, rateDrafts, savedRates]);

  const liveEffectiveTiers = useMemo<CommissionTiersByCategory>(() => {
    if (!isEditingRates) {
      return savedTierPercentages;
    }
    const resolveCat = (cat: ActiveCommissionCategory): CommissionTierPercentages => {
      const draft = tierDrafts[cat];
      const values: number[] = [];
      for (const tier of COMMISSION_TIER_KEYS) {
        const raw = draft[tier].trim();
        if (!/^\d+$/.test(raw)) {
          return savedTierPercentages[cat];
        }
        const n = Number.parseInt(raw, 10);
        if (n < 1 || n > 300) {
          return savedTierPercentages[cat];
        }
        values.push(n);
      }
      if (!(values[0] < values[1] && values[1] < values[2])) {
        return savedTierPercentages[cat];
      }
      return { '80': values[0], '90': values[1], '100': values[2] };
    };
    return {
      FLAGSHIP: resolveCat('FLAGSHIP'),
      MASS: resolveCat('MASS'),
    };
  }, [isEditingRates, tierDrafts, savedTierPercentages]);

  // Başka aya ait veri hiçbir zaman seçili ayın primi gibi gösterilmez
  const monthMovements = useMemo(
    () => (loadedMonth.key === monthKey ? loadedMonth.movements : []),
    [loadedMonth, monthKey]
  );

  const loadMonth = useCallback(async () => {
    const seq = ++loadSeqRef.current;
    setIsLoading(true);
    setLoadError(null);
    try {
      const res = await fetchMovementsInRange(monthInfo.start, monthInfo.end);
      if (seq !== loadSeqRef.current) {
        return;
      }
      setLoadedMonth({ key: monthKey, movements: res.movements });
      setSource(res.source);
      setLoadError(res.error ?? null);
    } finally {
      if (seq === loadSeqRef.current) {
        setIsLoading(false);
      }
    }
  }, [fetchMovementsInRange, monthKey, monthInfo.start, monthInfo.end]);

  useEffect(() => {
    void loadMonth();
  }, [loadMonth, movements]);

  const report = useMemo(
    () =>
      calculateMonthlyCommission(monthMovements, {
        flagshipTarget: activeTarget.flagshipTarget,
        massTarget: activeTarget.massTarget,
        commissionRates: liveEffectiveRates,
        tierPercentages: liveEffectiveTiers,
      }),
    [
      monthMovements,
      activeTarget.flagshipTarget,
      activeTarget.massTarget,
      liveEffectiveRates,
      liveEffectiveTiers,
    ]
  );

  const handleSaveTargets = async (e: FormEvent) => {
    e.preventDefault();
    if (isSavingTargets) {
      return;
    }
    const nextFlagship = sanitizeNonNegativeInt(flagshipInput, -1);
    const nextMass = sanitizeNonNegativeInt(massInput, -1);
    if (nextFlagship < 0 || nextMass < 0) {
      setTargetFeedback({ ok: false, message: 'Hedef adetleri 0 veya pozitif tam sayı olmalıdır.' });
      return;
    }

    setIsSavingTargets(true);
    setTargetFeedback(null);
    try {
      const res = await saveMonthlyTarget(monthKey, nextFlagship, nextMass);
      if (!res.ok) {
        setTargetFeedback({
          ok: false,
          message: res.error || 'Hedefler kaydedilemedi.',
        });
        return;
      }
      setTargetFeedback({
        ok: true,
        message: `${monthInfo.label} hedefleri kaydedildi.`,
      });
      setIsEditingTargets(false);
    } finally {
      setIsSavingTargets(false);
    }
  };

  const toggleSegment = (segmentName: string) => {
    setExpandedSegments((prev) => ({
      ...prev,
      [segmentName]: !prev[segmentName],
    }));
  };

  const handleToggleRateAccordion = () => {
    setRateFeedback(null);
    setRateTableOpen((prev) => {
      if (prev) {
        setRateDrafts(ratesToDrafts(savedRates));
        setTierDrafts(tiersToDrafts(savedTierPercentages));
        setIsEditingRates(false);
      }
      return !prev;
    });
  };

  const handleToggleRateEdit = () => {
    setRateFeedback(null);
    if (isEditingRates) {
      setRateDrafts(ratesToDrafts(savedRates));
      setTierDrafts(tiersToDrafts(savedTierPercentages));
      setIsEditingRates(false);
      return;
    }
    setRateDrafts(ratesToDrafts(savedRates));
    setTierDrafts(tiersToDrafts(savedTierPercentages));
    setRateTableOpen(true);
    setIsEditingRates(true);
  };

  const handleRateInputChange = (
    segment: ActiveCommissionSegment,
    tier: CommissionTierKey,
    value: string
  ) => {
    setRateFeedback(null);
    setRateDrafts((prev) => ({
      ...prev,
      [segment]: {
        ...prev[segment],
        [tier]: value,
      },
    }));
  };

  const handleTierInputChange = (
    category: ActiveCommissionCategory,
    tier: CommissionTierKey,
    value: string
  ) => {
    setRateFeedback(null);
    setTierDrafts((prev) => ({
      ...prev,
      [category]: {
        ...prev[category],
        [tier]: value,
      },
    }));
  };

  const handleCancelRateEdit = () => {
    setRateDrafts(ratesToDrafts(savedRates));
    setTierDrafts(tiersToDrafts(savedTierPercentages));
    setRateFeedback(null);
    setIsEditingRates(false);
  };

  const handleResetDefaultRates = () => {
    setRateDrafts(ratesToDrafts(DEFAULT_COMMISSION_RATES));
    setTierDrafts(tiersToDrafts(DEFAULT_COMMISSION_TIERS_BY_CATEGORY));
    setRateFeedback(null);
  };

  const handleSaveRates = async (e: FormEvent) => {
    e.preventDefault();
    if (isSavingRates) {
      return;
    }

    const parsedTiers = {} as CommissionTiersByCategory;
    for (const cat of ['FLAGSHIP', 'MASS'] as const) {
      const catTiers = {} as CommissionTierPercentages;
      for (const tier of COMMISSION_TIER_KEYS) {
        const raw = tierDrafts[cat][tier].trim();
        if (!/^\d+$/.test(raw)) {
          setRateFeedback({
            ok: false,
            message: `${cat} yüzdelik dilimleri 1 ile 300 arasında tam sayı olmalıdır.`,
          });
          return;
        }
        const n = Number.parseInt(raw, 10);
        if (n < 1 || n > 300) {
          setRateFeedback({
            ok: false,
            message: `${cat} yüzdelik dilimleri 1 ile 300 arasında olmalıdır.`,
          });
          return;
        }
        catTiers[tier] = n;
      }
      if (!(catTiers['80'] < catTiers['90'] && catTiers['90'] < catTiers['100'])) {
        setRateFeedback({
          ok: false,
          message: `${cat} yüzdelik dilimleri soldan sağa artan sırada olmalıdır (ör. 80 < 90 < 100).`,
        });
        return;
      }
      parsedTiers[cat] = catTiers;
    }

    const parsedRates = {} as CommissionRatesBySegment;
    for (const cfg of ACTIVE_COMMISSION_SEGMENTS) {
      const segRates = {} as Record<CommissionTierKey, number>;
      for (const tier of COMMISSION_TIER_KEYS) {
        const raw = rateDrafts[cfg.segment][tier].trim();
        if (!/^\d+$/.test(raw)) {
          setRateFeedback({
            ok: false,
            message: `${cfg.segment} (%${parsedTiers[cfg.category][tier]}) prim tutarı 0 veya pozitif tam sayı olmalıdır.`,
          });
          return;
        }
        segRates[tier] = Number.parseInt(raw, 10);
      }
      parsedRates[cfg.segment] = segRates;
    }

    const nextRatesPayload = areCommissionRatesEqual(parsedRates, DEFAULT_COMMISSION_RATES)
      ? null
      : parsedRates;
    const nextTiersPayload = areCommissionTiersEqual(
      parsedTiers,
      DEFAULT_COMMISSION_TIERS_BY_CATEGORY
    )
      ? null
      : parsedTiers;

    setIsSavingRates(true);
    setRateFeedback(null);
    try {
      const res = await saveMonthlyTarget(
        monthKey,
        activeTarget.flagshipTarget,
        activeTarget.massTarget,
        nextRatesPayload,
        nextTiersPayload
      );
      if (!res.ok) {
        setRateFeedback({
          ok: false,
          message: res.error || 'Prim oranları kaydedilemedi.',
        });
        return;
      }
      setRateFeedback({
        ok: true,
        message: `${monthInfo.label} prim oranları kaydedildi.`,
      });
      setIsEditingRates(false);
    } finally {
      setIsSavingRates(false);
    }
  };

  const categoriesForTable: Array<{ category: ActiveCommissionCategory; label: string }> = [
    { category: 'FLAGSHIP', label: 'FLAGSHIP' },
    { category: 'MASS', label: 'MASS' },
  ];

  return (
    <div className="space-y-3.5">
      {/* Ay Seçici & Hedef Düzenleme Üst Kartı */}
      <section className="rounded-3xl bg-white dark:bg-[#131A2A] border border-slate-200/80 dark:border-slate-800 p-4 shadow-[0_2px_10px_-3px_rgba(15,23,42,0.06)] space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setTargetFeedback(null);
                setMonthKey((prev) => shiftMonthKey(prev, -1));
              }}
              aria-label="Önceki ay"
              className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-[#1B2438] text-slate-700 dark:text-slate-200 flex items-center justify-center active:scale-95 transition-transform"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <div className="px-2 min-w-[120px] text-center">
              <p className="text-sm font-extrabold text-slate-900 dark:text-slate-50">
                {monthInfo.label}
              </p>
              <p className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 inline-flex items-center gap-1">
                {isLoading ? (
                  <>
                    <Loader2 className="w-2.5 h-2.5 animate-spin" />
                    <span>Yükleniyor...</span>
                  </>
                ) : source === 'cloud' ? (
                  <>
                    <Cloud className="w-2.5 h-2.5 text-emerald-500" />
                    <span>Bulut verisi</span>
                  </>
                ) : (
                  <>
                    <HardDrive className="w-2.5 h-2.5" />
                    <span>Yerel veri</span>
                  </>
                )}
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                setTargetFeedback(null);
                setMonthKey((prev) => shiftMonthKey(prev, 1));
              }}
              aria-label="Sonraki ay"
              className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-[#1B2438] text-slate-700 dark:text-slate-200 flex items-center justify-center active:scale-95 transition-transform"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            aria-expanded={isEditingTargets}
            onClick={() => {
              setTargetFeedback(null);
              setIsEditingTargets((prev) => !prev);
            }}
            className={`min-h-[38px] px-3 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 border transition-colors ${
              isEditingTargets
                ? 'bg-[#1428A0] dark:bg-[#2962FF] text-white border-transparent'
                : 'bg-slate-50 dark:bg-[#1B2438] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Hedefleri Düzenle</span>
          </button>
        </div>

        {targetFeedback && (
          <div
            role="status"
            className={`rounded-2xl px-3 py-2 text-xs font-bold flex items-center gap-1.5 ${
              targetFeedback.ok
                ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30'
                : 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-500/30'
            }`}
          >
            {targetFeedback.ok ? (
              <Check className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            )}
            <span>{targetFeedback.message}</span>
          </div>
        )}

        {loadError && (
          <div
            role="alert"
            className="rounded-2xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 px-3 py-2 flex items-start gap-2 text-[11px] font-semibold text-amber-800 dark:text-amber-200"
          >
            <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            <span>{loadError}</span>
          </div>
        )}

        {isEditingTargets && (
          <form
            onSubmit={(e) => void handleSaveTargets(e)}
            className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2.5"
          >
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label
                  htmlFor="target-flagship-input"
                  className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1"
                >
                  Flagship %100 Hedefi
                </label>
                <input
                  id="target-flagship-input"
                  type="number"
                  min={0}
                  inputMode="numeric"
                  aria-label="Flagship %100 Hedefi"
                  value={flagshipInput}
                  onChange={(e) => setFlagshipInput(e.target.value)}
                  className="w-full min-h-[40px] px-3 rounded-xl bg-slate-50 dark:bg-[#1B2438] border border-slate-200 dark:border-slate-700 text-sm font-extrabold tabular-nums text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label
                  htmlFor="target-mass-input"
                  className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1"
                >
                  Mass %100 Hedefi
                </label>
                <input
                  id="target-mass-input"
                  type="number"
                  min={0}
                  inputMode="numeric"
                  aria-label="Mass %100 Hedefi"
                  value={massInput}
                  onChange={(e) => setMassInput(e.target.value)}
                  className="w-full min-h-[40px] px-3 rounded-xl bg-slate-50 dark:bg-[#1B2438] border border-slate-200 dark:border-slate-700 text-sm font-extrabold tabular-nums text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isSavingTargets}
              className="w-full min-h-[42px] rounded-2xl bg-[#1428A0] dark:bg-[#2962FF] text-white text-xs font-extrabold flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              <Check className="w-4 h-4" />
              <span>{isSavingTargets ? 'Kaydediliyor...' : 'Kaydet'}</span>
            </button>
          </form>
        )}
      </section>

      {/* Toplam Prim Havuzu Hero Kartı */}
      <section className="rounded-3xl bg-gradient-to-br from-[#1428A0] via-[#1D4ED8] to-[#2962FF] text-white p-4 shadow-md shadow-[#1428A0]/20 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-blue-100/90 inline-flex items-center gap-1.5">
              <Target className="w-3.5 h-3.5" />
              <span>Kazanılan Toplam Prim</span>
            </p>
            <p className="mt-1 text-3xl font-extrabold tracking-tight tabular-nums">
              {formatTryPrice(report.totalEarnedCommission)}
            </p>
          </div>
          <span className="w-10 h-10 rounded-2xl bg-white/15 flex items-center justify-center shrink-0">
            <Award className="w-5 h-5" />
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-extrabold tabular-nums">
          <span className="px-2.5 py-1 rounded-full bg-white/15">
            Flagship: {formatTryPrice(report.flagship.earnedCommission)}
          </span>
          <span className="px-2.5 py-1 rounded-full bg-white/15">
            Mass: {formatTryPrice(report.mass.earnedCommission)}
          </span>
          <span className="px-2.5 py-1 rounded-full bg-white/15">
            Toplam Satış: {report.totalQualifiedSold} adet
          </span>
        </div>

        {report.totalEarnedCommission === 0 && report.totalProjectedAt80 > 0 && (() => {
          const fT1 = report.flagship.tierPercentages['80'];
          const mT1 = report.mass.tierPercentages['80'];
          const firstTierLabel = fT1 === mT1 ? `%${fT1}` : `%${fT1} / %${mT1}`;
          return (
            <p className="rounded-2xl bg-white/12 px-3 py-2 text-[11px] font-bold text-blue-50">
              {firstTierLabel} barajı açılırsa mevcut satıştan tahmini prim:{' '}
              <span className="tabular-nums underline">
                {formatTryPrice(report.totalProjectedAt80)}
              </span>
            </p>
          );
        })()}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-white/15">
          <div className="flex flex-wrap items-center gap-1.5">
            {report.staffContributions.length > 0 ? (
              report.staffContributions.map((staff) => (
                <span
                  key={staff.staffName}
                  className="px-2.5 py-0.5 rounded-full bg-slate-950/25 text-[11px] font-bold tabular-nums"
                >
                  {staff.staffName}: {staff.totalSold} adet
                </span>
              ))
            ) : (
              <span className="text-[11px] text-blue-100/80">
                Bu ay için henüz satış katkısı yok
              </span>
            )}
          </div>

          {report.transferredExcludedCount > 0 && (
            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-blue-100/90 tabular-nums">
              <Truck className="w-3 h-3" />
              <span>{report.transferredExcludedCount} sevk hariç</span>
            </span>
          )}
        </div>
      </section>

      {/* Ay sonuna kalan güne göre günlük satış temposu */}
      {loadedMonth.key === monthKey && (
        <TargetPaceCard monthKey={monthKey} flagship={report.flagship} mass={report.mass} />
      )}

      {/* FLAGSHIP & MASS Kategori Kartları */}
      <CategoryTargetCard
        summary={report.flagship}
        accent="flagship"
        expandedSegments={expandedSegments}
        onToggleSegment={toggleSegment}
      />

      <CategoryTargetCard
        summary={report.mass}
        accent="mass"
        expandedSegments={expandedSegments}
        onToggleSegment={toggleSegment}
      />

      {/* Prim Oran Tablosu (Varsayılan Kapalı Akordeon — Kalem İkonu Açılınca Görünür) */}
      <section className="rounded-3xl bg-white dark:bg-[#131A2A] border border-slate-200/80 dark:border-slate-800 shadow-[0_2px_10px_-3px_rgba(15,23,42,0.06)] overflow-hidden">
        <div className="flex items-center justify-between gap-2 px-4 py-2.5">
          <button
            type="button"
            aria-expanded={rateTableOpen}
            onClick={handleToggleRateAccordion}
            className="flex-1 min-w-0 py-1 flex items-center justify-between gap-2 text-left hover:opacity-85 transition-opacity"
          >
            <span className="inline-flex items-center gap-2 text-xs font-extrabold text-slate-800 dark:text-slate-100 min-w-0">
              <Info className="w-4 h-4 text-[#1428A0] dark:text-blue-400 shrink-0" />
              <span className="truncate">Prim Oran Tablosu (Other Cities)</span>
            </span>
            <ChevronDown
              className={`w-4 h-4 text-slate-400 transition-transform shrink-0 ${
                rateTableOpen ? 'rotate-180' : ''
              }`}
            />
          </button>

          {rateTableOpen && (
            <button
              type="button"
              onClick={handleToggleRateEdit}
              aria-label="Prim oranlarını düzenle"
              aria-pressed={isEditingRates}
              title="Prim oranlarını düzenle"
              className={`w-8 h-8 rounded-xl border flex items-center justify-center shrink-0 transition-colors active:scale-95 ${
                isEditingRates
                  ? 'bg-[#1428A0] dark:bg-[#2962FF] text-white border-transparent'
                  : 'bg-slate-50 dark:bg-[#1B2438] text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:text-[#1428A0] dark:hover:text-blue-300'
              }`}
            >
              <Pencil className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {rateTableOpen && (
          <div className="border-t border-slate-100 dark:border-slate-800 px-4 py-3 space-y-3">
            {rateFeedback && (
              <div
                role="status"
                className={`rounded-2xl px-3 py-2 text-xs font-bold flex items-center gap-1.5 ${
                  rateFeedback.ok
                    ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30'
                    : 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-500/30'
                }`}
              >
                {rateFeedback.ok ? (
                  <Check className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>{rateFeedback.message}</span>
              </div>
            )}

            {isEditingRates ? (
              <form onSubmit={(e) => void handleSaveRates(e)} className="space-y-3.5">
                <p className="rounded-2xl bg-blue-50/80 dark:bg-blue-500/10 border border-blue-200/80 dark:border-blue-500/25 px-3 py-2 text-[11px] font-semibold text-[#1428A0] dark:text-blue-200">
                  Yazdığınız yüzdelik dilimler ve prim tutarları yukarıdaki tabloda anlık olarak
                  hesaplanır. Kalıcı olması için Oranları Kaydet&apos;e dokunun.
                </p>

                {categoriesForTable.map((group) => {
                  const catTierDraft = tierDrafts[group.category];
                  const liveCatTiers = liveEffectiveTiers[group.category];
                  return (
                    <div key={group.category} className="space-y-2">
                      <p className="text-[11px] font-extrabold uppercase tracking-wide text-[#1428A0] dark:text-blue-300">
                        {group.label}
                      </p>

                      {/* Yüzdelik Dilim Düzenleyici (Fiyat kutularıyla paralel 3 kolon) */}
                      <div className="rounded-xl bg-[#EEF2FF]/70 dark:bg-[#1E293B]/80 border border-blue-200/70 dark:border-blue-500/30 px-3 py-2.5 space-y-2">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-extrabold text-[#1428A0] dark:text-blue-200">
                            Hedef Yüzdelik Dilimleri
                          </span>
                          <span className="font-bold text-[#1428A0] dark:text-blue-300 tabular-nums text-[11px]">
                            %{liveCatTiers['80']} / %{liveCatTiers['90']} / %{liveCatTiers['100']}
                          </span>
                        </div>
                        <div className="grid grid-cols-3 gap-2">
                          {COMMISSION_TIER_KEYS.map((tier, idx) => {
                            const tierInputId = `tier-${group.category}-${tier}`.toLowerCase();
                            return (
                              <div key={tier}>
                                <label
                                  htmlFor={tierInputId}
                                  className="block text-[10px] font-bold text-slate-600 dark:text-slate-300 mb-1"
                                >
                                  {idx + 1}. Dilim (%)
                                </label>
                                <input
                                  id={tierInputId}
                                  type="number"
                                  min={1}
                                  max={300}
                                  inputMode="numeric"
                                  aria-label={`${group.label} ${idx + 1}. yüzdelik dilim`}
                                  value={catTierDraft[tier]}
                                  onChange={(e) =>
                                    handleTierInputChange(group.category, tier, e.target.value)
                                  }
                                  className="w-full min-h-[36px] px-2 rounded-lg bg-white dark:bg-[#131A2A] border border-blue-200 dark:border-slate-600 text-xs font-extrabold tabular-nums text-center text-[#1428A0] dark:text-blue-200"
                                />
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      <div className="space-y-2">
                        {ACTIVE_COMMISSION_SEGMENTS.filter((s) => s.category === group.category).map(
                          (seg) => {
                            const liveSegRates = liveEffectiveRates[seg.segment];
                            const segDraft = rateDrafts[seg.segment];
                            return (
                              <div
                                key={seg.segment}
                                className="rounded-xl bg-slate-50 dark:bg-[#1B2438]/60 border border-slate-200/80 dark:border-slate-700 px-3 py-2.5 space-y-2"
                              >
                                <div className="flex items-center justify-between gap-2 text-xs">
                                  <span className="font-extrabold text-slate-900 dark:text-slate-100">
                                    {seg.segment}
                                  </span>
                                  <span className="font-bold text-emerald-700 dark:text-emerald-300 tabular-nums text-[11px]">
                                    ₺{liveSegRates['80']} / ₺{liveSegRates['90']} / ₺
                                    {liveSegRates['100']}
                                  </span>
                                </div>
                                <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                                  {seg.models.join(' • ')}
                                </p>

                                <div className="grid grid-cols-3 gap-2">
                                  {COMMISSION_TIER_KEYS.map((tier, idx) => {
                                    const inputId = `rate-${seg.segment}-${tier}`
                                      .toLowerCase()
                                      .replace(/\s+/g, '-');
                                    return (
                                      <div key={tier}>
                                        <label
                                          htmlFor={inputId}
                                          className="block text-[10px] font-bold text-slate-600 dark:text-slate-300 mb-1 tabular-nums"
                                        >
                                          %{liveCatTiers[tier]} (₺)
                                        </label>
                                        <input
                                          id={inputId}
                                          type="number"
                                          min={0}
                                          inputMode="numeric"
                                          aria-label={`${seg.segment} ${idx + 1}. dilim primi`}
                                          value={segDraft[tier]}
                                          onChange={(e) =>
                                            handleRateInputChange(seg.segment, tier, e.target.value)
                                          }
                                          className="w-full min-h-[36px] px-2 rounded-lg bg-white dark:bg-[#131A2A] border border-slate-200 dark:border-slate-700 text-xs font-extrabold tabular-nums text-center text-slate-900 dark:text-white"
                                        />
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            );
                          }
                        )}
                      </div>
                    </div>
                  );
                })}

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="submit"
                    disabled={isSavingRates}
                    className="flex-1 min-w-[140px] min-h-[42px] rounded-2xl bg-[#1428A0] dark:bg-[#2962FF] text-white text-xs font-extrabold flex items-center justify-center gap-1.5 disabled:opacity-50"
                  >
                    <Check className="w-4 h-4" />
                    <span>{isSavingRates ? 'Kaydediliyor...' : 'Oranları Kaydet'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={isSavingRates}
                    onClick={handleResetDefaultRates}
                    className="min-h-[42px] px-3 rounded-2xl bg-slate-100 dark:bg-[#1B2438] text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Varsayılana Sıfırla</span>
                  </button>
                  <button
                    type="button"
                    disabled={isSavingRates}
                    onClick={handleCancelRateEdit}
                    className="min-h-[42px] px-3 rounded-2xl bg-slate-100 dark:bg-[#1B2438] text-slate-700 dark:text-slate-200 text-xs font-bold"
                  >
                    Vazgeç
                  </button>
                </div>
              </form>
            ) : (
              categoriesForTable.map((group) => {
                const catTiers = liveEffectiveTiers[group.category];
                return (
                  <div key={group.category} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[11px] font-extrabold uppercase tracking-wide text-[#1428A0] dark:text-blue-300">
                        {group.label}
                      </p>
                      <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 tabular-nums">
                        %{catTiers['80']} / %{catTiers['90']} / %{catTiers['100']}
                      </span>
                    </div>
                    <div className="space-y-1.5">
                      {ACTIVE_COMMISSION_SEGMENTS.filter((s) => s.category === group.category).map(
                        (seg) => {
                          const segRates = liveEffectiveRates[seg.segment];
                          return (
                            <div
                              key={seg.segment}
                              className="rounded-xl bg-slate-50 dark:bg-[#1B2438]/60 border border-slate-200/70 dark:border-slate-800 px-3 py-2 space-y-1"
                            >
                              <div className="flex items-center justify-between gap-2 text-xs">
                                <span className="font-extrabold text-slate-900 dark:text-slate-100">
                                  {seg.segment}
                                </span>
                                <span className="font-bold text-emerald-700 dark:text-emerald-300 tabular-nums text-[11px]">
                                  ₺{segRates['80']} / ₺{segRates['90']} / ₺{segRates['100']}
                                </span>
                              </div>
                              <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                                {seg.models.join(' • ')}
                              </p>
                            </div>
                          );
                        }
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}
      </section>
    </div>
  );
}
