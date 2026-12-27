import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Calendar,
  Check,
  ChevronDown,
  Cloud,
  Copy,
  Download,
  FileText,
  HardDrive,
  Loader2,
  MessageCircle,
  RefreshCw,
  Send,
  TrendingUp,
  Truck,
} from 'lucide-react';
import { ACTIVE_SERIES, CATALOG_SERIES } from '../../data/samsungCatalog';
import { useInventory } from '../../store/InventoryContext';
import type { SeriesName, StockMovement } from '../../types/inventory';
import {
  formatDailySalesReport,
  formatPeriodSalesCsv,
  formatPeriodSalesReport,
  formatWhatsAppStockReport,
} from '../../utils/reportFormatter';
import { computePeriodSalesReport } from '../../utils/salesReportAnalytics';
import { HorizontalScrollStrip } from '../common/HorizontalScrollStrip';

type DatePresetId = 'today' | 'yesterday' | 'last7' | 'thisMonth' | 'lastMonth' | 'custom';

function toDateInputValue(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseDateInputValue(raw: string): Date {
  const match = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) {
    return new Date();
  }
  return new Date(
    Number.parseInt(match[1], 10),
    Number.parseInt(match[2], 10) - 1,
    Number.parseInt(match[3], 10)
  );
}

function formatShortTrDate(raw: string): string {
  return parseDateInputValue(raw).toLocaleDateString('tr-TR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

function getPresetRange(preset: Exclude<DatePresetId, 'custom'>): { start: string; end: string } {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  if (preset === 'today') {
    const val = toDateInputValue(today);
    return { start: val, end: val };
  }
  if (preset === 'yesterday') {
    const y = new Date(today);
    y.setDate(y.getDate() - 1);
    const val = toDateInputValue(y);
    return { start: val, end: val };
  }
  if (preset === 'last7') {
    const s = new Date(today);
    s.setDate(s.getDate() - 6);
    return { start: toDateInputValue(s), end: toDateInputValue(today) };
  }
  if (preset === 'thisMonth') {
    const s = new Date(today.getFullYear(), today.getMonth(), 1);
    return { start: toDateInputValue(s), end: toDateInputValue(today) };
  }
  // lastMonth
  const s = new Date(today.getFullYear(), today.getMonth() - 1, 1);
  const e = new Date(today.getFullYear(), today.getMonth(), 0);
  return { start: toDateInputValue(s), end: toDateInputValue(e) };
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback aşağıda
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.readOnly = true;
    textarea.setAttribute('aria-hidden', 'true');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

const SERIES_BAR_COLORS: Record<SeriesName, string> = {
  'S Serisi': 'bg-[#1428A0] dark:bg-blue-500',
  'A Serisi': 'bg-teal-500 dark:bg-teal-400',
  'Z Serisi': 'bg-violet-500 dark:bg-violet-400',
  'Note Serisi': 'bg-amber-500 dark:bg-amber-400',
  'M Serisi': 'bg-sky-500 dark:bg-sky-400',
  Diğer: 'bg-slate-400 dark:bg-slate-500',
};

const DATE_PRESETS: Array<{ id: Exclude<DatePresetId, 'custom'>; label: string }> = [
  { id: 'today', label: 'Bugün' },
  { id: 'yesterday', label: 'Dün' },
  { id: 'last7', label: 'Son 7 Gün' },
  { id: 'thisMonth', label: 'Bu Ay' },
  { id: 'lastMonth', label: 'Geçen Ay' },
];

export function ReportsView() {
  const { variants, movements, staffList, fetchMovementsInRange } = useInventory();

  const initialRange = useMemo(() => getPresetRange('thisMonth'), []);
  const [activePreset, setActivePreset] = useState<DatePresetId>('thisMonth');
  const [startDateStr, setStartDateStr] = useState(initialRange.start);
  const [endDateStr, setEndDateStr] = useState(initialRange.end);
  const [staffFilter, setStaffFilter] = useState<string>('Tüm Danışmanlar');
  const [seriesFilter, setSeriesFilter] = useState<SeriesName | 'Tümü'>('Tümü');

  const [rangeMovements, setRangeMovements] = useState<StockMovement[]>(movements);
  const [rangeSource, setRangeSource] = useState<'cloud' | 'local'>('local');
  const [isLoadingRange, setIsLoadingRange] = useState(false);
  const [rangeError, setRangeError] = useState<string | null>(null);
  const [isRetroExpanded, setIsRetroExpanded] = useState(false);
  const [expandedSeries, setExpandedSeries] = useState<Record<string, boolean>>({});
  const [dailyOpen, setDailyOpen] = useState(false);

  const [copiedTarget, setCopiedTarget] = useState<'period' | 'stock' | 'sales' | null>(null);
  const [includePricesInReport, setIncludePricesInReport] = useState(false);

  const loadSeqRef = useRef(0);
  const loadRangeReport = useCallback(async () => {
    const seq = ++loadSeqRef.current;
    const s = parseDateInputValue(startDateStr);
    const e = parseDateInputValue(endDateStr);
    setIsLoadingRange(true);
    setRangeError(null);
    try {
      const res = await fetchMovementsInRange(s, e);
      if (seq !== loadSeqRef.current) {
        return;
      }
      setRangeMovements(res.movements);
      setRangeSource(res.source);
      setRangeError(res.error ?? null);
    } finally {
      if (seq === loadSeqRef.current) {
        setIsLoadingRange(false);
      }
    }
  }, [startDateStr, endDateStr, fetchMovementsInRange]);

  useEffect(() => {
    void loadRangeReport();
  }, [loadRangeReport]);

  const startDateObj = useMemo(() => parseDateInputValue(startDateStr), [startDateStr]);
  const endDateObj = useMemo(() => parseDateInputValue(endDateStr), [endDateStr]);

  const analytics = useMemo(
    () =>
      computePeriodSalesReport(rangeMovements, variants, {
        startDate: startDateObj,
        endDate: endDateObj,
        staffFilter,
        seriesFilter,
      }),
    [rangeMovements, variants, startDateObj, endDateObj, staffFilter, seriesFilter]
  );

  const startDateLabel = useMemo(() => formatShortTrDate(startDateStr), [startDateStr]);
  const endDateLabel = useMemo(() => formatShortTrDate(endDateStr), [endDateStr]);

  const periodReportText = useMemo(
    () =>
      formatPeriodSalesReport(analytics, {
        startDateLabel,
        endDateLabel,
        staffFilter,
        seriesFilter,
      }),
    [analytics, startDateLabel, endDateLabel, staffFilter, seriesFilter]
  );

  const stockReport = useMemo(
    () => formatWhatsAppStockReport(variants, undefined, { includePrices: includePricesInReport }),
    [variants, includePricesInReport]
  );
  const salesReport = useMemo(() => formatDailySalesReport(movements), [movements]);

  const handleSelectPreset = (preset: Exclude<DatePresetId, 'custom'>) => {
    const next = getPresetRange(preset);
    setActivePreset(preset);
    setStartDateStr(next.start);
    setEndDateStr(next.end);
  };

  const handleCopy = async (target: 'period' | 'stock' | 'sales', text: string) => {
    const ok = await copyTextToClipboard(text);
    if (ok) {
      setCopiedTarget(target);
      window.setTimeout(() => {
        setCopiedTarget((curr) => (curr === target ? null : curr));
      }, 2000);
    }
  };

  const handleDownloadCsv = () => {
    const csv = formatPeriodSalesCsv(analytics, {
      startDateLabel,
      endDateLabel,
    });
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `samsung-satis-raporu-${startDateStr}_${endDateStr}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const advisorOptions = useMemo(() => {
    const list = ['Tüm Danışmanlar', ...staffList];
    return Array.from(new Set(list));
  }, [staffList]);

  const visibleSeriesFilters = useMemo(() => {
    const extras = analytics.seriesBreakdown
      .map((s) => s.series)
      .filter((s) => !ACTIVE_SERIES.includes(s));
    return ['Tümü', ...ACTIVE_SERIES, ...Array.from(new Set(extras))] as Array<
      SeriesName | 'Tümü'
    >;
  }, [analytics.seriesBreakdown]);

  return (
    <div className="space-y-3.5">
      {/* Geriye Dönük Satış & Seri Raporu (Varsayılan Kapalı Akordeon) */}
      <section className="rounded-3xl bg-white dark:bg-[#131A2A] border border-slate-200/80 dark:border-slate-800 shadow-[0_2px_10px_-3px_rgba(15,23,42,0.06)] overflow-hidden">
        <button
          type="button"
          aria-expanded={isRetroExpanded}
          onClick={() => setIsRetroExpanded((prev) => !prev)}
          className="w-full p-4 flex items-center justify-between gap-2 text-left hover:bg-slate-50/80 dark:hover:bg-slate-800/35 transition-colors"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-2xl bg-[#E8ECFA] dark:bg-blue-500/20 text-[#1428A0] dark:text-blue-300 flex items-center justify-center shrink-0">
              <BarChart3 className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h2 className="text-sm font-extrabold text-slate-900 dark:text-slate-50 truncate">
                Geriye Dönük Satış &amp; Seri Raporu
              </h2>
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 truncate tabular-nums">
                {startDateLabel} – {endDateLabel} • {analytics.netSold} satış
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                rangeSource === 'cloud'
                  ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
                  : 'bg-slate-100 text-slate-600 dark:bg-[#1B2438] dark:text-slate-300'
              }`}
            >
              {rangeSource === 'cloud' ? (
                <Cloud className="w-3 h-3" />
              ) : (
                <HardDrive className="w-3 h-3" />
              )}
              <span>{rangeSource === 'cloud' ? 'Bulut' : 'Yerel'}</span>
            </span>
            <ChevronDown
              className={`w-4 h-4 text-slate-400 transition-transform duration-200 ${
                isRetroExpanded ? 'rotate-180' : ''
              }`}
            />
          </div>
        </button>

        {isRetroExpanded && (
          <div className="px-4 pb-4 pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
            {/* Hızlı Tarih Önayarları */}
            <HorizontalScrollStrip className="flex items-center gap-1.5 pb-0.5">
              {DATE_PRESETS.map((preset) => {
                const active = activePreset === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleSelectPreset(preset.id)}
                    className={`min-h-[36px] px-3 rounded-full text-xs font-bold shrink-0 border transition-colors ${
                      active
                        ? 'bg-[#1428A0] dark:bg-[#2962FF] text-white border-transparent shadow-xs'
                        : 'bg-slate-50 dark:bg-[#1B2438] text-slate-700 dark:text-slate-300 border-slate-200/80 dark:border-slate-700'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </HorizontalScrollStrip>

            {/* Başlangıç & Bitiş Tarihi Seçici */}
            <div className="grid grid-cols-[1fr_1fr_auto] gap-2 items-end">
              <div>
                <label
                  htmlFor="report-start-date"
                  className="block text-[10px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-1"
                >
                  Başlangıç
                </label>
                <input
                  id="report-start-date"
                  type="date"
                  aria-label="Başlangıç tarihi"
                  value={startDateStr}
                  max={endDateStr}
                  onChange={(e) => {
                    if (e.target.value) {
                      setActivePreset('custom');
                      setStartDateStr(e.target.value);
                    }
                  }}
                  className="w-full min-h-[38px] px-2.5 rounded-xl bg-slate-50 dark:bg-[#1B2438] border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-white tabular-nums"
                />
              </div>

              <div>
                <label
                  htmlFor="report-end-date"
                  className="block text-[10px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-1"
                >
                  Bitiş
                </label>
                <input
                  id="report-end-date"
                  type="date"
                  aria-label="Bitiş tarihi"
                  value={endDateStr}
                  min={startDateStr}
                  onChange={(e) => {
                    if (e.target.value) {
                      setActivePreset('custom');
                      setEndDateStr(e.target.value);
                    }
                  }}
                  className="w-full min-h-[38px] px-2.5 rounded-xl bg-slate-50 dark:bg-[#1B2438] border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-white tabular-nums"
                />
              </div>

              <button
                type="button"
                disabled={isLoadingRange}
                onClick={() => void loadRangeReport()}
                aria-label="Raporu Getir"
                className="min-h-[38px] px-3 rounded-xl bg-[#1428A0] dark:bg-[#2962FF] text-white text-xs font-extrabold inline-flex items-center gap-1.5 disabled:opacity-50 active:scale-95 transition-transform"
              >
                {isLoadingRange ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="w-3.5 h-3.5" />
                )}
                <span>Getir</span>
              </button>
            </div>

            {/* Danışman Filtreleri */}
            <HorizontalScrollStrip className="flex items-center gap-1.5 pb-0.5">
              {advisorOptions.map((advisor) => {
                const active = staffFilter === advisor;
                return (
                  <button
                    key={advisor}
                    type="button"
                    onClick={() => setStaffFilter(advisor)}
                    className={`min-h-[34px] px-3 rounded-full text-[11px] font-bold shrink-0 border transition-colors ${
                      active
                        ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-950 border-transparent'
                        : 'bg-slate-50 dark:bg-[#1B2438] text-slate-600 dark:text-slate-300 border-slate-200/80 dark:border-slate-700'
                    }`}
                  >
                    {advisor}
                  </button>
                );
              })}
            </HorizontalScrollStrip>

            {/* Seri Filtreleri */}
            <HorizontalScrollStrip className="flex items-center gap-1.5 pb-0.5">
              {visibleSeriesFilters.map((seriesOpt) => {
                const active = seriesFilter === seriesOpt;
                return (
                  <button
                    key={seriesOpt}
                    type="button"
                    onClick={() => setSeriesFilter(seriesOpt)}
                    className={`min-h-[32px] px-2.5 rounded-full text-[11px] font-bold shrink-0 border transition-colors ${
                      active
                        ? 'bg-[#E8ECFA] dark:bg-blue-500/25 text-[#1428A0] dark:text-blue-200 border-[#1428A0]/30 dark:border-blue-400/40'
                        : 'bg-white dark:bg-[#131A2A] text-slate-600 dark:text-slate-400 border-slate-200/80 dark:border-slate-800'
                    }`}
                  >
                    {seriesOpt}
                  </button>
                );
              })}
            </HorizontalScrollStrip>

            {rangeError && (
              <div
                role="alert"
                className="rounded-2xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 px-3 py-2 flex items-start gap-2 text-[11px] font-semibold text-amber-800 dark:text-amber-200"
              >
                <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>{rangeError}</span>
              </div>
            )}

            {/* Genel Durum Özeti KPI Satırı */}
            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-2xl bg-[#E8ECFA]/60 dark:bg-blue-500/15 border border-[#1428A0]/15 dark:border-blue-500/25 px-3 py-2.5">
                <p className="text-[10px] font-bold text-[#1428A0] dark:text-blue-300 truncate">
                  Net Satış
                </p>
                <p className="mt-0.5 text-xl font-extrabold text-[#1428A0] dark:text-blue-200 tabular-nums">
                  {analytics.netSold}
                </p>
              </div>

              <div className="rounded-2xl bg-slate-50 dark:bg-[#1B2438]/70 border border-slate-200/80 dark:border-slate-800 px-3 py-2.5">
                <p className="text-[10px] font-bold text-slate-500 dark:text-slate-400 truncate">
                  İade
                </p>
                <p className="mt-0.5 text-xl font-extrabold text-amber-600 dark:text-amber-400 tabular-nums">
                  {analytics.returnedCount}
                </p>
              </div>

              <div className="rounded-2xl bg-slate-50 dark:bg-[#1B2438]/70 border border-slate-200/80 dark:border-slate-800 px-3 py-2.5">
                <p className="text-[10px] font-bold text-slate-500 dark:text-slate-400 truncate inline-flex items-center gap-1">
                  <Truck className="w-3 h-3 text-indigo-500" />
                  <span>Sevk (Hariç)</span>
                </p>
                <p className="mt-0.5 text-xl font-extrabold text-indigo-600 dark:text-indigo-300 tabular-nums">
                  {analytics.transferredCount}
                </p>
              </div>
            </div>

            {/* Günlük Ortalama & Danışman Rozetleri */}
            <div className="rounded-2xl bg-slate-50/80 dark:bg-[#1B2438]/55 border border-slate-200/70 dark:border-slate-800 px-3 py-2.5 space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 font-bold text-slate-600 dark:text-slate-300">
                  <TrendingUp className="w-3.5 h-3.5 text-[#1428A0] dark:text-blue-400" />
                  <span>Günlük Ortalama ({analytics.totalDays} gün)</span>
                </span>
                <span className="font-extrabold text-slate-900 dark:text-slate-50 tabular-nums">
                  {analytics.dailyAverage} adet/gün
                </span>
              </div>

              {analytics.staffBreakdown.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1 border-t border-slate-200/70 dark:border-slate-700/60">
                  {analytics.staffBreakdown.map((staff) => (
                    <span
                      key={staff.staffName}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white dark:bg-[#131A2A] border border-slate-200/80 dark:border-slate-700 text-[11px] font-extrabold text-slate-800 dark:text-slate-100 tabular-nums"
                    >
                      <span>{staff.staffName}:</span>
                      <span className="text-[#1428A0] dark:text-blue-300">{staff.netSold} adet</span>
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Seri Bazlı Satış Tablosu */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-extrabold text-slate-800 dark:text-slate-100">
                  Seri Bazlı Satış Dağılımı
                </h3>
                <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                  {startDateLabel} – {endDateLabel}
                </span>
              </div>

              {analytics.seriesBreakdown.length > 0 ? (
                <div className="space-y-2">
                  {analytics.seriesBreakdown.map((item) => {
                    const isOpen = Boolean(expandedSeries[item.series]);
                    return (
                      <div
                        key={item.series}
                        className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-[#1B2438]/55 overflow-hidden"
                      >
                        <button
                          type="button"
                          aria-expanded={isOpen}
                          onClick={() =>
                            setExpandedSeries((prev) => ({
                              ...prev,
                              [item.series]: !prev[item.series],
                            }))
                          }
                          className="w-full px-3.5 py-2.5 text-left hover:bg-slate-100/70 dark:hover:bg-slate-800/45 transition-colors space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-extrabold text-slate-900 dark:text-slate-50">
                              {item.series}
                            </span>
                            <div className="flex items-center gap-2 shrink-0 tabular-nums">
                              <span className="text-xs font-extrabold text-[#1428A0] dark:text-blue-300">
                                {item.netSold} adet
                              </span>
                              <span className="px-1.5 py-0.5 rounded-md bg-white dark:bg-[#131A2A] border border-slate-200 dark:border-slate-700 text-[10px] font-bold text-slate-600 dark:text-slate-300">
                                %{item.sharePercent}
                              </span>
                              <ChevronDown
                                className={`w-3.5 h-3.5 text-slate-400 transition-transform ${
                                  isOpen ? 'rotate-180' : ''
                                }`}
                              />
                            </div>
                          </div>

                          <div className="h-1.5 w-full rounded-full bg-slate-200/80 dark:bg-slate-800 overflow-hidden">
                            <div
                              className={`h-full rounded-full ${SERIES_BAR_COLORS[item.series]}`}
                              style={{ width: `${Math.min(100, Math.max(4, item.sharePercent))}%` }}
                            />
                          </div>
                        </button>

                        {isOpen && (
                          <div className="border-t border-slate-200/70 dark:border-slate-800 bg-white dark:bg-[#131A2A] px-3.5 py-2.5 space-y-2 text-xs">
                            {item.models.length > 0 && (
                              <div className="space-y-1">
                                {item.models.map((m) => (
                                  <div
                                    key={m.model}
                                    className="flex items-center justify-between gap-2 text-[11px]"
                                  >
                                    <span className="font-semibold text-slate-700 dark:text-slate-200 truncate">
                                      {m.model}
                                    </span>
                                    <span className="font-extrabold text-slate-900 dark:text-slate-50 tabular-nums shrink-0">
                                      {m.netSold} adet
                                    </span>
                                  </div>
                                ))}
                              </div>
                            )}

                            {item.byStaff.length > 0 && (
                              <div className="pt-1.5 border-t border-slate-100 dark:border-slate-800 flex flex-wrap gap-1.5">
                                {item.byStaff.map((st) => (
                                  <span
                                    key={st.staffName}
                                    className="px-2 py-0.5 rounded-md bg-slate-50 dark:bg-[#1B2438] text-[10px] font-bold text-slate-600 dark:text-slate-300 tabular-nums"
                                  >
                                    {st.staffName}: {st.netSold}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="rounded-2xl bg-slate-50 dark:bg-[#1B2438]/50 border border-dashed border-slate-200 dark:border-slate-700 p-4 text-center text-xs text-slate-500 dark:text-slate-400">
                  Seçili tarih aralığı ve filtreler için satış kaydı bulunamadı.
                </div>
              )}
            </div>

            {/* Günlük Dağılım (Açılır/Kapanır) */}
            {analytics.dailyBreakdown.length > 0 && (
              <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 overflow-hidden">
                <button
                  type="button"
                  aria-expanded={dailyOpen}
                  onClick={() => setDailyOpen((prev) => !prev)}
                  className="w-full px-3.5 py-2.5 bg-slate-50/80 dark:bg-[#1B2438]/60 flex items-center justify-between gap-2 text-xs font-extrabold text-slate-800 dark:text-slate-100"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-[#1428A0] dark:text-blue-400" />
                    <span>Günlük Dağılım ({analytics.dailyBreakdown.length} gün)</span>
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 text-slate-400 transition-transform ${
                      dailyOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {dailyOpen && (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-52 overflow-y-auto bg-white dark:bg-[#131A2A]">
                    {analytics.dailyBreakdown.map((day) => (
                      <div
                        key={day.dateKey}
                        className="px-3.5 py-2 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-bold text-slate-800 dark:text-slate-100 tabular-nums">
                            {day.dateLabel}
                          </p>
                          <div className="flex flex-wrap gap-1 mt-0.5">
                            {CATALOG_SERIES.map((s) => {
                              const count = day.bySeries[s];
                              if (!count) return null;
                              return (
                                <span
                                  key={s}
                                  className="text-[10px] font-semibold text-slate-500 dark:text-slate-400"
                                >
                                  {s}: {count}
                                </span>
                              );
                            })}
                          </div>
                        </div>

                        <div className="text-right shrink-0 tabular-nums">
                          <span className="font-extrabold text-[#1428A0] dark:text-blue-300">
                            {day.netSold} satış
                          </span>
                          {day.transferredCount > 0 && (
                            <p className="text-[10px] font-semibold text-indigo-600 dark:text-indigo-300">
                              +{day.transferredCount} sevk
                            </p>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Dışa Aktarım Butonları */}
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => void handleCopy('period', periodReportText)}
                className="min-h-[42px] px-2.5 rounded-2xl bg-slate-100 dark:bg-[#1B2438] text-slate-800 dark:text-slate-100 text-[11px] font-extrabold flex items-center justify-center gap-1 active:scale-95 transition-transform"
              >
                {copiedTarget === 'period' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span className="text-emerald-700 dark:text-emerald-300">Kopyalandı</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Kopyala</span>
                  </>
                )}
              </button>

              <a
                href={`https://wa.me/?text=${encodeURIComponent(periodReportText)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[42px] px-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-extrabold flex items-center justify-center gap-1 active:scale-95 transition-transform"
              >
                <Send className="w-3.5 h-3.5" />
                <span>WhatsApp</span>
              </a>

              <button
                type="button"
                onClick={handleDownloadCsv}
                className="min-h-[42px] px-2.5 rounded-2xl bg-[#E8ECFA] dark:bg-blue-500/20 text-[#1428A0] dark:text-blue-200 text-[11px] font-extrabold flex items-center justify-center gap-1 active:scale-95 transition-transform"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Excel (CSV)</span>
              </button>
            </div>
          </div>
        )}
      </section>

      {/* WhatsApp Güncel Stok Listesi */}
      <section className="rounded-3xl bg-white dark:bg-[#131A2A] border border-slate-200/80 dark:border-slate-800 p-4 shadow-[0_2px_10px_-3px_rgba(15,23,42,0.06)] space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-9 h-9 rounded-2xl bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
              <MessageCircle className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h2 className="text-sm font-extrabold text-slate-900 dark:text-slate-50 truncate">
                WhatsApp Güncel Stok Listesi
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Anlık mağaza stok özeti
              </p>
            </div>
          </div>

          <button
            type="button"
            aria-pressed={includePricesInReport}
            onClick={() => setIncludePricesInReport((prev) => !prev)}
            className={`min-h-[34px] px-2.5 rounded-xl text-[11px] font-extrabold shrink-0 border transition-colors ${
              includePricesInReport
                ? 'bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-500/20 dark:text-emerald-300 dark:border-emerald-500/40'
                : 'bg-slate-50 text-slate-600 border-slate-200 dark:bg-[#1B2438] dark:text-slate-300 dark:border-slate-700'
            }`}
          >
            {includePricesInReport ? 'Fiyatlar Dahil' : 'Fiyat Ekle'}
          </button>
        </div>

        <pre className="max-h-56 overflow-y-auto rounded-2xl bg-slate-50 dark:bg-[#0B0F1A] border border-slate-200/80 dark:border-slate-800 p-3 font-mono text-[11px] leading-relaxed text-slate-700 dark:text-slate-200 whitespace-pre-wrap break-words">
          {stockReport}
        </pre>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => void handleCopy('stock', stockReport)}
            className="min-h-[44px] px-3 rounded-2xl bg-slate-100 dark:bg-[#1B2438] text-slate-800 dark:text-slate-100 text-xs font-extrabold flex items-center justify-center gap-1.5 active:scale-95 transition-transform"
          >
            {copiedTarget === 'stock' ? (
              <>
                <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <span className="text-emerald-700 dark:text-emerald-300">Kopyalandı!</span>
              </>
            ) : (
              <>
                <Copy className="w-4 h-4" />
                <span>Panoya Kopyala</span>
              </>
            )}
          </button>

          <a
            href={`https://wa.me/?text=${encodeURIComponent(stockReport)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[44px] px-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 active:scale-95 transition-transform"
          >
            <Send className="w-4 h-4" />
            <span>WhatsApp&apos;ta Paylaş</span>
          </a>
        </div>
      </section>

      {/* Gün Sonu Satış Raporu */}
      <section className="rounded-3xl bg-white dark:bg-[#131A2A] border border-slate-200/80 dark:border-slate-800 p-4 shadow-[0_2px_10px_-3px_rgba(15,23,42,0.06)] space-y-3">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-9 h-9 rounded-2xl bg-[#E8ECFA] dark:bg-blue-500/20 text-[#1428A0] dark:text-blue-300 flex items-center justify-center shrink-0">
            <FileText className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <h2 className="text-sm font-extrabold text-slate-900 dark:text-slate-50 truncate">
              Gün Sonu Satış Raporu
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Bugünkü satışlar ve danışman dağılımı
            </p>
          </div>
        </div>

        <pre className="max-h-56 overflow-y-auto rounded-2xl bg-slate-50 dark:bg-[#0B0F1A] border border-slate-200/80 dark:border-slate-800 p-3 font-mono text-[11px] leading-relaxed text-slate-700 dark:text-slate-200 whitespace-pre-wrap break-words">
          {salesReport}
        </pre>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => void handleCopy('sales', salesReport)}
            className="min-h-[44px] px-3 rounded-2xl bg-slate-100 dark:bg-[#1B2438] text-slate-800 dark:text-slate-100 text-xs font-extrabold flex items-center justify-center gap-1.5 active:scale-95 transition-transform"
          >
            {copiedTarget === 'sales' ? (
              <>
                <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <span className="text-emerald-700 dark:text-emerald-300">Kopyalandı!</span>
              </>
            ) : (
              <>
                <Copy className="w-4 h-4" />
                <span>Panoya Kopyala</span>
              </>
            )}
          </button>

          <a
            href={`https://wa.me/?text=${encodeURIComponent(salesReport)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[44px] px-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 active:scale-95 transition-transform"
          >
            <Send className="w-4 h-4" />
            <span>WhatsApp&apos;ta Paylaş</span>
          </a>
        </div>
      </section>
    </div>
  );
}
