import {
  ACTIVE_COMMISSION_SEGMENTS,
  resolveCommissionSegment,
  sanitizeCommissionRates,
  sanitizeCommissionTiersByCategory,
  type ActiveCommissionCategory,
  type ActiveCommissionSegment,
  type CommissionRatesBySegment,
  type CommissionTierKey,
  type CommissionTierPercentages,
  type CommissionTiersByCategory,
} from '../data/commissionConfig';
import { canonicalizeModelName, getModelDedupeKey } from '../data/samsungCatalog';
import type { StockMovement } from '../types/inventory';
import { isReportMovement } from './movements';

export interface SegmentCommissionBreakdown {
  category: ActiveCommissionCategory;
  segment: ActiveCommissionSegment;
  models: readonly string[];
  ratesByTier: Record<CommissionTierKey, number>;
  netSold: number;
  activeRate: number;
  earnedCommission: number;
  projectedAt80: number;
  projectedAt90: number;
  projectedAt100: number;
  modelBreakdown: Array<{ model: string; netSold: number }>;
}

export interface CategoryCommissionSummary {
  category: ActiveCommissionCategory;
  label: string;
  target: number;
  tierPercentages: CommissionTierPercentages;
  threshold80: number;
  threshold90: number;
  threshold100: number;
  netSold: number;
  progressPercent: number;
  activeTier: CommissionTierKey | null;
  nextTier: CommissionTierKey | null;
  remainingToNextTier: number;
  earnedCommission: number;
  projectedAt80: number;
  projectedAt90: number;
  projectedAt100: number;
  segments: SegmentCommissionBreakdown[];
}

export interface MonthlyCommissionReport {
  flagship: CategoryCommissionSummary;
  mass: CategoryCommissionSummary;
  totalQualifiedSold: number;
  totalEarnedCommission: number;
  totalProjectedAt80: number;
  totalProjectedAt90: number;
  totalProjectedAt100: number;
  transferredExcludedCount: number;
  outOfScopeSoldCount: number;
  staffContributions: Array<{
    staffName: string;
    flagshipSold: number;
    massSold: number;
    totalSold: number;
  }>;
}

function buildCategorySummary(
  category: ActiveCommissionCategory,
  label: string,
  rawTarget: number,
  resolvedRates: CommissionRatesBySegment,
  tierPercentages: CommissionTierPercentages,
  segmentModelsMap: Map<
    ActiveCommissionSegment,
    Map<string, { displayName: string; net: number }>
  >
): CategoryCommissionSummary {
  const safeTarget = Number.isFinite(rawTarget) ? Math.max(0, Math.round(rawTarget)) : 0;
  const threshold80 = safeTarget > 0 ? Math.ceil((safeTarget * tierPercentages['80']) / 100) : 0;
  const threshold90 = safeTarget > 0 ? Math.ceil((safeTarget * tierPercentages['90']) / 100) : 0;
  const threshold100 = safeTarget > 0 ? Math.ceil((safeTarget * tierPercentages['100']) / 100) : 0;

  const categoryConfigs = ACTIVE_COMMISSION_SEGMENTS.filter((c) => c.category === category);

  const preliminarySegments = categoryConfigs.map((cfg) => {
    const modelMap = segmentModelsMap.get(cfg.segment);
    const modelBreakdown = modelMap
      ? Array.from(modelMap.values())
          .map((entry) => ({ model: entry.displayName, netSold: Math.max(0, entry.net) }))
          .filter((entry) => entry.netSold > 0)
          .sort((a, b) => b.netSold - a.netSold || a.model.localeCompare(b.model, 'tr'))
      : [];

    const segmentNetSold = modelBreakdown.reduce((sum, item) => sum + item.netSold, 0);

    return {
      cfg,
      netSold: segmentNetSold,
      modelBreakdown,
    };
  });

  const netSold = preliminarySegments.reduce((sum, s) => sum + s.netSold, 0);

  let activeTier: CommissionTierKey | null = null;
  if (safeTarget > 0) {
    if (netSold >= threshold100) {
      activeTier = '100';
    } else if (netSold >= threshold90) {
      activeTier = '90';
    } else if (netSold >= threshold80) {
      activeTier = '80';
    }
  }

  let nextTier: CommissionTierKey | null = null;
  let remainingToNextTier = 0;
  if (safeTarget > 0) {
    if (activeTier === null) {
      nextTier = '80';
      remainingToNextTier = Math.max(0, threshold80 - netSold);
    } else if (activeTier === '80') {
      nextTier = '90';
      remainingToNextTier = Math.max(0, threshold90 - netSold);
    } else if (activeTier === '90') {
      nextTier = '100';
      remainingToNextTier = Math.max(0, threshold100 - netSold);
    }
  }

  const progressPercent = safeTarget > 0 ? Math.round((netSold / safeTarget) * 100) : 0;

  const segments: SegmentCommissionBreakdown[] = preliminarySegments.map(
    ({ cfg, netSold: segNet, modelBreakdown }) => {
      const ratesByTier = resolvedRates[cfg.segment];
      const activeRate = activeTier ? ratesByTier[activeTier] : 0;
      return {
        category: cfg.category,
        segment: cfg.segment,
        models: cfg.models,
        ratesByTier,
        netSold: segNet,
        activeRate,
        earnedCommission: segNet * activeRate,
        projectedAt80: segNet * ratesByTier['80'],
        projectedAt90: segNet * ratesByTier['90'],
        projectedAt100: segNet * ratesByTier['100'],
        modelBreakdown,
      };
    }
  );

  return {
    category,
    label,
    target: safeTarget,
    tierPercentages,
    threshold80,
    threshold90,
    threshold100,
    netSold,
    progressPercent,
    activeTier,
    nextTier,
    remainingToNextTier,
    earnedCommission: segments.reduce((sum, s) => sum + s.earnedCommission, 0),
    projectedAt80: segments.reduce((sum, s) => sum + s.projectedAt80, 0),
    projectedAt90: segments.reduce((sum, s) => sum + s.projectedAt90, 0),
    projectedAt100: segments.reduce((sum, s) => sum + s.projectedAt100, 0),
    segments,
  };
}

/**
 * Mağaza havuzu (Sefa + Gül toplam net satış) üzerinden Flagship & Mass
 * %80 / %90 / %100 hedef barajlarını ve segment primlerini hesaplar.
 * Sevk (`transfer`) hareketleri satış/prim hesabına kesinlikle dahil edilmez.
 */
export function calculateMonthlyCommission(
  movements: StockMovement[],
  targets: {
    flagshipTarget: number;
    massTarget: number;
    commissionRates?: Partial<CommissionRatesBySegment>;
    tierPercentages?: Partial<CommissionTiersByCategory>;
  }
): MonthlyCommissionReport {
  const resolvedRates = sanitizeCommissionRates(targets.commissionRates);
  const resolvedTiers = sanitizeCommissionTiersByCategory(targets.tierPercentages);
  const segmentModelsMap = new Map<
    ActiveCommissionSegment,
    Map<string, { displayName: string; net: number }>
  >();

  const staffMap = new Map<
    string,
    { displayName: string; flagshipSold: number; massSold: number }
  >();

  let transferredExcludedCount = 0;
  let outOfScopeNet = 0;

  for (const m of movements) {
    if (!isReportMovement(m)) {
      continue;
    }

    const qty = Math.abs(m.delta);
    if (m.type === 'transfer' || m.type === 'adjust') {
      transferredExcludedCount += m.type === 'transfer' ? qty : -qty;
      continue;
    }

    const signedQty = m.type === 'sale' ? qty : -qty;
    const segmentCfg = resolveCommissionSegment(m.modelSnapshot);

    if (!segmentCfg) {
      outOfScopeNet += signedQty;
      continue;
    }

    const canonicalModel = canonicalizeModelName(m.modelSnapshot) || m.modelSnapshot;
    const modelKey = getModelDedupeKey(canonicalModel);

    let modelMap = segmentModelsMap.get(segmentCfg.segment);
    if (!modelMap) {
      modelMap = new Map();
      segmentModelsMap.set(segmentCfg.segment, modelMap);
    }

    const prevModel = modelMap.get(modelKey) ?? { displayName: canonicalModel, net: 0 };
    prevModel.net += signedQty;
    modelMap.set(modelKey, prevModel);

    const actorDisplay = (m.staffName || 'Sistem').trim() || 'Sistem';
    const actorKey = actorDisplay.toLocaleLowerCase('tr-TR');
    const prevStaff = staffMap.get(actorKey) ?? {
      displayName: actorDisplay,
      flagshipSold: 0,
      massSold: 0,
    };
    if (segmentCfg.category === 'FLAGSHIP') {
      prevStaff.flagshipSold += signedQty;
    } else {
      prevStaff.massSold += signedQty;
    }
    staffMap.set(actorKey, prevStaff);
  }

  const flagship = buildCategorySummary(
    'FLAGSHIP',
    'FLAGSHIP',
    targets.flagshipTarget,
    resolvedRates,
    resolvedTiers.FLAGSHIP,
    segmentModelsMap
  );
  const mass = buildCategorySummary(
    'MASS',
    'MASS',
    targets.massTarget,
    resolvedRates,
    resolvedTiers.MASS,
    segmentModelsMap
  );

  const staffContributions = Array.from(staffMap.values())
    .map((entry) => {
      const flagshipSold = Math.max(0, entry.flagshipSold);
      const massSold = Math.max(0, entry.massSold);
      return {
        staffName: entry.displayName,
        flagshipSold,
        massSold,
        totalSold: flagshipSold + massSold,
      };
    })
    .filter((entry) => entry.totalSold > 0)
    .sort((a, b) => b.totalSold - a.totalSold || a.staffName.localeCompare(b.staffName, 'tr'));

  return {
    flagship,
    mass,
    totalQualifiedSold: flagship.netSold + mass.netSold,
    totalEarnedCommission: flagship.earnedCommission + mass.earnedCommission,
    totalProjectedAt80: flagship.projectedAt80 + mass.projectedAt80,
    totalProjectedAt90: flagship.projectedAt90 + mass.projectedAt90,
    totalProjectedAt100: flagship.projectedAt100 + mass.projectedAt100,
    transferredExcludedCount: Math.max(0, transferredExcludedCount),
    outOfScopeSoldCount: Math.max(0, outOfScopeNet),
    staffContributions,
  };
}
