import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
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
  SlidersHorizontal,
  Target,
  Truck,
} from 'lucide-react';
import {
  ACTIVE_COMMISSION_SEGMENTS,
  DEFAULT_FLAGSHIP_TARGET,
  DEFAULT_MASS_TARGET,
  type ActiveCommissionCategory,
} from '../../data/commissionConfig';
import { useInventory } from '../../store/InventoryContext';
import type { StockMovement } from '../../types/inventory';
import {
  calculateMonthlyCommission,
  type CategoryCommissionSummary,
} from '../../utils/commissionEngine';
import { formatTryPrice } from '../../utils/priceUtils';
import { sanitizeNonNegativeInt } from '../../utils/validation';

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

function getTierBadgeMeta(activeTier: CategoryCommissionSummary['activeTier']): {
  label: string;
  classes: string;
} {
  if (activeTier === '100') {
    return {
      label: '%100 Tamamlandı',
      classes:
        'bg-gradient-to-r from-emerald-500 to-green-500 text-white shadow-sm shadow-emerald-500/30',
    };
  }
  if (activeTier === '90') {
    return {
      label: '%90 Aktif',
      classes: 'bg-emerald-500 text-white shadow-xs shadow-emerald-500/25',
    };
  }
  if (activeTier === '80') {
    return {
      label: '%80 Aktif',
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
  const tierMeta = getTierBadgeMeta(summary.activeTier);
  const clampedPercent = Math.min(100, Math.max(0, summary.progressPercent));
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
      ? `%${summary.nextTier} barajına ${summary.remainingToNextTier} adet kaldı`
      : '%100 hedefi tamamlandı!';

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

      {/* İlerleme Çubuğu + %80 / %90 / %100 İşaretçileri */}
      <div className="space-y-1.5">
        <div className="relative h-3 w-full rounded-full bg-slate-100 dark:bg-[#1B2438] overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-300 ${barFillClass}`}
            style={{ width: `${clampedPercent}%` }}
          />
          <span
            aria-hidden="true"
            className="absolute top-0 bottom-0 w-0.5 bg-white/80 dark:bg-slate-900/70"
            style={{ left: '80%' }}
          />
          <span
            aria-hidden="true"
            className="absolute top-0 bottom-0 w-0.5 bg-white/80 dark:bg-slate-900/70"
            style={{ left: '90%' }}
          />
        </div>

        <div className="flex items-center justify-between gap-2 text-[10px] font-bold text-slate-500 dark:text-slate-400 tabular-nums">
          <span className="text-slate-700 dark:text-slate-200">{statusText}</span>
          <span className="shrink-0">
            %80: {summary.threshold80} • %90: {summary.threshold90} • %100: {summary.threshold100}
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
                            %{tierKey}: ₺{seg.ratesByTier[tierKey]}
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
  const [monthMovements, setMonthMovements] = useState<StockMovement[]>([]);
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

  useEffect(() => {
    setFlagshipInput(String(activeTarget.flagshipTarget));
    setMassInput(String(activeTarget.massTarget));
  }, [activeTarget.monthKey, activeTarget.flagshipTarget, activeTarget.massTarget]);

  const loadMonth = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const res = await fetchMovementsInRange(monthInfo.start, monthInfo.end);
      setMonthMovements(res.movements);
      setSource(res.source);
      setLoadError(res.error ?? null);
    } finally {
      setIsLoading(false);
    }
  }, [fetchMovementsInRange, monthInfo.start, monthInfo.end]);

  useEffect(() => {
    void loadMonth();
  }, [loadMonth, movements]);

  const report = useMemo(
    () =>
      calculateMonthlyCommission(monthMovements, {
        flagshipTarget: activeTarget.flagshipTarget,
        massTarget: activeTarget.massTarget,
      }),
    [monthMovements, activeTarget.flagshipTarget, activeTarget.massTarget]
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

        {report.totalEarnedCommission === 0 && report.totalProjectedAt80 > 0 && (
          <p className="rounded-2xl bg-white/12 px-3 py-2 text-[11px] font-bold text-blue-50">
            %80 barajı açılırsa mevcut satıştan tahmini prim:{' '}
            <span className="tabular-nums underline">
              {formatTryPrice(report.totalProjectedAt80)}
            </span>
          </p>
        )}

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

      {/* Prim Oran Tablosu (Varsayılan Kapalı Akordeon) */}
      <section className="rounded-3xl bg-white dark:bg-[#131A2A] border border-slate-200/80 dark:border-slate-800 shadow-[0_2px_10px_-3px_rgba(15,23,42,0.06)] overflow-hidden">
        <button
          type="button"
          aria-expanded={rateTableOpen}
          onClick={() => setRateTableOpen((prev) => !prev)}
          className="w-full px-4 py-3.5 flex items-center justify-between gap-2 text-left hover:bg-slate-50/80 dark:hover:bg-slate-800/35 transition-colors"
        >
          <span className="inline-flex items-center gap-2 text-xs font-extrabold text-slate-800 dark:text-slate-100">
            <Info className="w-4 h-4 text-[#1428A0] dark:text-blue-400" />
            <span>Prim Oran Tablosu (Other Cities)</span>
          </span>
          <ChevronDown
            className={`w-4 h-4 text-slate-400 transition-transform ${
              rateTableOpen ? 'rotate-180' : ''
            }`}
          />
        </button>

        {rateTableOpen && (
          <div className="border-t border-slate-100 dark:border-slate-800 px-4 py-3 space-y-3">
            {categoriesForTable.map((group) => (
              <div key={group.category} className="space-y-1.5">
                <p className="text-[11px] font-extrabold uppercase tracking-wide text-[#1428A0] dark:text-blue-300">
                  {group.label}
                </p>
                <div className="space-y-1.5">
                  {ACTIVE_COMMISSION_SEGMENTS.filter((s) => s.category === group.category).map(
                    (seg) => (
                      <div
                        key={seg.segment}
                        className="rounded-xl bg-slate-50 dark:bg-[#1B2438]/60 border border-slate-200/70 dark:border-slate-800 px-3 py-2 space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-extrabold text-slate-900 dark:text-slate-100">
                            {seg.segment}
                          </span>
                          <span className="font-bold text-emerald-700 dark:text-emerald-300 tabular-nums text-[11px]">
                            ₺{seg.ratesByTier['80']} / ₺{seg.ratesByTier['90']} / ₺
                            {seg.ratesByTier['100']}
                          </span>
                        </div>
                        <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                          {seg.models.join(' • ')}
                        </p>
                      </div>
                    )
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
