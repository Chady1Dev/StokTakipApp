import { describe, expect, it } from 'vitest';
import {
  ACTIVE_COMMISSION_SEGMENTS,
  resolveCommissionSegment,
} from '../data/commissionConfig';
import { ACTIVE_13_MODELS } from '../data/samsungCatalog';
import { calculateMonthlyCommission } from '../utils/commissionEngine';
import type { StockMovement } from '../types/inventory';

function makeMovement(overrides: Partial<StockMovement> & { id: string }): StockMovement {
  return {
    storeCode: 'TEKNOSA-SAMSUNG-01',
    variantId: 'var-1',
    modelSnapshot: 'Galaxy S26 Ultra',
    storageSnapshot: '256 GB',
    colorSnapshot: 'Siyah',
    type: 'sale',
    delta: -1,
    prevQty: 5,
    newQty: 4,
    staffName: 'Sefa',
    createdAt: '2026-11-15T12:00:00.000Z',
    ...overrides,
  };
}

describe('commissionConfig & commissionEngine', () => {
  it('resolves all 13 active models and shorthand aliases to the exact 5 segments while returning null for inactive models', () => {
    expect(ACTIVE_13_MODELS).toHaveLength(13);
    expect(ACTIVE_COMMISSION_SEGMENTS).toHaveLength(5);

    const expectedByModel: Record<string, { segment: string; rates: [number, number, number] }> = {
      'Galaxy Z Fold8 Ultra': { segment: 'Foldable', rates: [250, 350, 500] },
      'Galaxy Z Fold8': { segment: 'Foldable', rates: [250, 350, 500] },
      'Galaxy Z Flip8': { segment: 'Foldable', rates: [250, 350, 500] },
      'Galaxy S26 Ultra': { segment: 'Flagship High', rates: [175, 225, 350] },
      'Galaxy S26+': { segment: 'Flagship High', rates: [175, 225, 350] },
      'Galaxy S26': { segment: 'Flagship High', rates: [175, 225, 350] },
      'Galaxy S26 FE': { segment: 'Flagship Low', rates: [100, 140, 200] },
      'Galaxy A57 5G': { segment: 'Mass High', rates: [30, 40, 60] },
      'Galaxy A37 5G': { segment: 'Mass Low', rates: [20, 30, 40] },
      'Galaxy A27 5G': { segment: 'Mass Low', rates: [20, 30, 40] },
      'Galaxy A18 LTE': { segment: 'Mass Low', rates: [20, 30, 40] },
      'Galaxy A17': { segment: 'Mass Low', rates: [20, 30, 40] },
      'Galaxy A08 LTE': { segment: 'Mass Low', rates: [20, 30, 40] },
    };

    for (const model of ACTIVE_13_MODELS) {
      const resolved = resolveCommissionSegment(model);
      expect(resolved).not.toBeNull();
      expect(resolved!.segment).toBe(expectedByModel[model].segment);
      expect([
        resolved!.ratesByTier['80'],
        resolved!.ratesByTier['90'],
        resolved!.ratesByTier['100'],
      ]).toEqual(expectedByModel[model].rates);
    }

    // Shorthand & legacy A17 aliases
    expect(resolveCommissionSegment('Z-Fold 8')?.segment).toBe('Foldable');
    expect(resolveCommissionSegment('Z Fold 8')?.segment).toBe('Foldable');
    expect(resolveCommissionSegment('Z-Fold 8 Ultra')?.segment).toBe('Foldable');
    expect(resolveCommissionSegment('Z-Flip 8')?.segment).toBe('Foldable');
    expect(resolveCommissionSegment('A57')?.segment).toBe('Mass High');
    expect(resolveCommissionSegment('A37')?.segment).toBe('Mass Low');
    expect(resolveCommissionSegment('A27')?.segment).toBe('Mass Low');
    expect(resolveCommissionSegment('A18')?.segment).toBe('Mass Low');
    expect(resolveCommissionSegment('A17')?.segment).toBe('Mass Low');
    expect(resolveCommissionSegment('Galaxy A17 4G')?.segment).toBe('Mass Low');
    expect(resolveCommissionSegment('Galaxy A17 5G')?.segment).toBe('Mass Low');
    expect(resolveCommissionSegment('A08')?.segment).toBe('Mass Low');

    // Out-of-scope / legacy / non-phone models
    expect(resolveCommissionSegment('Galaxy Z Fold7')).toBeNull();
    expect(resolveCommissionSegment('Galaxy A56 5G')).toBeNull();
    expect(resolveCommissionSegment('Galaxy Tab S10')).toBeNull();
    expect(resolveCommissionSegment('Galaxy Watch 8')).toBeNull();
  });

  it('computes Flagship pooled commission across below-80, %80, %90, and %100 thresholds (target 162)', () => {
    // 129 Flagship (< threshold80 = 130) -> activeTier null, 0 earned, remaining 1, projectedAt80 > 0
    const under80Moves: StockMovement[] = [
      makeMovement({ id: 'f1', modelSnapshot: 'Galaxy Z Fold8', delta: -9, staffName: 'Sefa' }),
      makeMovement({ id: 'f2', modelSnapshot: 'Galaxy S26 Ultra', delta: -100, staffName: 'Gül' }),
      makeMovement({ id: 'f3', modelSnapshot: 'Galaxy S26 FE', delta: -20, staffName: 'Sefa' }),
    ];
    const under80 = calculateMonthlyCommission(under80Moves, {
      flagshipTarget: 162,
      massTarget: 200,
    });

    expect(under80.flagship.threshold80).toBe(130);
    expect(under80.flagship.threshold90).toBe(146);
    expect(under80.flagship.threshold100).toBe(162);
    expect(under80.flagship.netSold).toBe(129);
    expect(under80.flagship.activeTier).toBeNull();
    expect(under80.flagship.nextTier).toBe('80');
    expect(under80.flagship.remainingToNextTier).toBe(1);
    expect(under80.flagship.earnedCommission).toBe(0);
    expect(under80.flagship.projectedAt80).toBe(9 * 250 + 100 * 175 + 20 * 100);
    expect(under80.staffContributions).toEqual([
      { staffName: 'Gül', flagshipSold: 100, massSold: 0, totalSold: 100 },
      { staffName: 'Sefa', flagshipSold: 29, massSold: 0, totalSold: 29 },
    ]);

    // 130 Flagship (10 Foldable + 100 Flagship High + 20 S26 FE) -> %80 tier unlocked = 22.000 TL
    const at80Moves: StockMovement[] = [
      makeMovement({ id: 'f1', modelSnapshot: 'Galaxy Z Fold8 Ultra', delta: -10, staffName: 'Sefa' }),
      makeMovement({ id: 'f2', modelSnapshot: 'Galaxy S26 Ultra', delta: -100, staffName: 'Gül' }),
      makeMovement({ id: 'f3', modelSnapshot: 'Galaxy S26 FE', delta: -20, staffName: 'Sefa' }),
    ];
    const at80 = calculateMonthlyCommission(at80Moves, {
      flagshipTarget: 162,
      massTarget: 200,
    });

    expect(at80.flagship.netSold).toBe(130);
    expect(at80.flagship.activeTier).toBe('80');
    expect(at80.flagship.nextTier).toBe('90');
    expect(at80.flagship.remainingToNextTier).toBe(16);
    expect(at80.flagship.earnedCommission).toBe(22000);
    expect(at80.flagship.segments.find((s) => s.segment === 'Foldable')?.earnedCommission).toBe(2500);
    expect(at80.flagship.segments.find((s) => s.segment === 'Flagship High')?.earnedCommission).toBe(17500);
    expect(at80.flagship.segments.find((s) => s.segment === 'Flagship Low')?.earnedCommission).toBe(2000);

    // 146 Flagship (10 Foldable + 116 Flagship High + 20 S26 FE) -> %90 tier (350 / 225 / 140)
    const at90Moves: StockMovement[] = [
      makeMovement({ id: 'f1', modelSnapshot: 'Galaxy Z Fold8', delta: -10 }),
      makeMovement({ id: 'f2', modelSnapshot: 'Galaxy S26+', delta: -116 }),
      makeMovement({ id: 'f3', modelSnapshot: 'Galaxy S26 FE', delta: -20 }),
    ];
    const at90 = calculateMonthlyCommission(at90Moves, {
      flagshipTarget: 162,
      massTarget: 200,
    });
    expect(at90.flagship.activeTier).toBe('90');
    expect(at90.flagship.nextTier).toBe('100');
    expect(at90.flagship.remainingToNextTier).toBe(16);
    expect(at90.flagship.earnedCommission).toBe(10 * 350 + 116 * 225 + 20 * 140);

    // 162 Flagship (10 Foldable + 132 Flagship High + 20 S26 FE) -> %100 tier (500 / 350 / 200)
    const at100Moves: StockMovement[] = [
      makeMovement({ id: 'f1', modelSnapshot: 'Galaxy Z Flip8', delta: -10 }),
      makeMovement({ id: 'f2', modelSnapshot: 'Galaxy S26', delta: -132 }),
      makeMovement({ id: 'f3', modelSnapshot: 'Galaxy S26 FE', delta: -20 }),
    ];
    const at100 = calculateMonthlyCommission(at100Moves, {
      flagshipTarget: 162,
      massTarget: 200,
    });
    expect(at100.flagship.activeTier).toBe('100');
    expect(at100.flagship.nextTier).toBeNull();
    expect(at100.flagship.remainingToNextTier).toBe(0);
    expect(at100.flagship.earnedCommission).toBe(10 * 500 + 132 * 350 + 20 * 200);
  });

  it('computes Mass pooled thresholds and excludes Sevk (transfer), subtracts İade (return), and isolates out-of-scope models', () => {
    // Mass target 100 -> 79 sold + transfer + out-of-scope + restock => 0 earned
    const baseMassMoves: StockMovement[] = [
      makeMovement({ id: 'm1', modelSnapshot: 'Galaxy A57 5G', delta: -30, staffName: 'Sefa' }),
      makeMovement({ id: 'm2', modelSnapshot: 'Galaxy A37 5G', delta: -49, staffName: 'Gül' }),
      // Transfer (Sevk) must NEVER count towards target/commission
      makeMovement({
        id: 't1',
        modelSnapshot: 'Galaxy A57 5G',
        type: 'transfer',
        delta: -25,
        staffName: 'Sefa',
      }),
      // Out-of-scope legacy / tablet sales
      makeMovement({
        id: 'o1',
        modelSnapshot: 'Galaxy Tab S10',
        type: 'sale',
        delta: -12,
        staffName: 'Gül',
      }),
      // Restock / adjustment ignored
      makeMovement({
        id: 'r1',
        modelSnapshot: 'Galaxy A57 5G',
        type: 'restock',
        delta: 10,
      }),
    ];

    const mass79 = calculateMonthlyCommission(baseMassMoves, {
      flagshipTarget: 162,
      massTarget: 100,
    });
    expect(mass79.mass.netSold).toBe(79);
    expect(mass79.mass.activeTier).toBeNull();
    expect(mass79.mass.remainingToNextTier).toBe(1);
    expect(mass79.mass.earnedCommission).toBe(0);
    expect(mass79.transferredExcludedCount).toBe(25);
    expect(mass79.outOfScopeSoldCount).toBe(12);

    // 80 Mass (30 Mass High + 50 Mass Low) -> %80 tier (30 / 20)
    const mass80 = calculateMonthlyCommission(
      [
        ...baseMassMoves,
        makeMovement({ id: 'm3', modelSnapshot: 'Galaxy A17', delta: -1, staffName: 'Gül' }),
      ],
      { flagshipTarget: 162, massTarget: 100 }
    );
    expect(mass80.mass.netSold).toBe(80);
    expect(mass80.mass.activeTier).toBe('80');
    expect(mass80.mass.earnedCommission).toBe(30 * 30 + 50 * 20);

    // 90 Mass (30 Mass High + 60 Mass Low) -> %90 tier (40 / 30)
    const mass90 = calculateMonthlyCommission(
      [
        ...baseMassMoves,
        makeMovement({ id: 'm3', modelSnapshot: 'Galaxy A18 LTE', delta: -11, staffName: 'Gül' }),
      ],
      { flagshipTarget: 162, massTarget: 100 }
    );
    expect(mass90.mass.netSold).toBe(90);
    expect(mass90.mass.activeTier).toBe('90');
    expect(mass90.mass.earnedCommission).toBe(30 * 40 + 60 * 30);

    // 100 Mass (30 Mass High + 70 Mass Low), then a return of 1 drops it to 99 -> %90 tier!
    const mass100Moves = [
      ...baseMassMoves,
      makeMovement({ id: 'm3', modelSnapshot: 'Galaxy A08 LTE', delta: -21, staffName: 'Gül' }),
    ];
    const mass100 = calculateMonthlyCommission(mass100Moves, {
      flagshipTarget: 162,
      massTarget: 100,
    });
    expect(mass100.mass.netSold).toBe(100);
    expect(mass100.mass.activeTier).toBe('100');
    expect(mass100.mass.earnedCommission).toBe(30 * 60 + 70 * 40);

    const massAfterReturn = calculateMonthlyCommission(
      [
        ...mass100Moves,
        makeMovement({
          id: 'ret1',
          modelSnapshot: 'Galaxy A57 5G',
          type: 'return',
          delta: 1,
          staffName: 'Sefa',
        }),
      ],
      { flagshipTarget: 162, massTarget: 100 }
    );
    expect(massAfterReturn.mass.netSold).toBe(99);
    expect(massAfterReturn.mass.activeTier).toBe('90');
    expect(massAfterReturn.mass.earnedCommission).toBe(29 * 40 + 70 * 30);
  });

  it('recalculates earned and projected commissions dynamically using custom commissionRates overrides', () => {
    const moves: StockMovement[] = [
      makeMovement({ id: 'c1', modelSnapshot: 'Galaxy Z Fold8', delta: -2 }),
      makeMovement({ id: 'c2', modelSnapshot: 'Galaxy S26 Ultra', delta: -8 }),
      makeMovement({ id: 'c3', modelSnapshot: 'Galaxy A57 5G', delta: -5 }),
    ];

    const custom = calculateMonthlyCommission(moves, {
      flagshipTarget: 10,
      massTarget: 5,
      commissionRates: {
        Foldable: { '80': 300, '90': 450, '100': 700 },
        'Flagship High': { '80': 200, '90': 300, '100': 500 },
        'Mass High': { '80': 50, '90': 75, '100': 100 },
      },
    });

    expect(custom.flagship.activeTier).toBe('100');
    expect(custom.flagship.earnedCommission).toBe(2 * 700 + 8 * 500);
    expect(custom.flagship.projectedAt80).toBe(2 * 300 + 8 * 200);
    expect(custom.flagship.projectedAt90).toBe(2 * 450 + 8 * 300);
    expect(custom.mass.activeTier).toBe('100');
    expect(custom.mass.earnedCommission).toBe(5 * 100);
    expect(custom.totalEarnedCommission).toBe(2 * 700 + 8 * 500 + 5 * 100);
    // Unspecified segments safely retain defaults
    expect(custom.flagship.segments.find((s) => s.segment === 'Flagship Low')?.ratesByTier).toEqual({
      '80': 100,
      '90': 140,
      '100': 200,
    });
  });

  it('computes dynamic thresholds and unlocked tiers when custom tierPercentages are supplied', () => {
    // Flagship target 100, sold 75 -> default 80% wouldn't unlock, but 75/85/100 unlocks tier 1
    // Mass target 100, sold 80 -> default 80% unlocks tier 1, but 70/80/95 unlocks tier 2
    const moves: StockMovement[] = [
      makeMovement({ id: 'tp1', modelSnapshot: 'Galaxy S26 Ultra', delta: -75 }),
      makeMovement({ id: 'tp2', modelSnapshot: 'Galaxy A57 5G', delta: -80 }),
    ];

    const res = calculateMonthlyCommission(moves, {
      flagshipTarget: 100,
      massTarget: 100,
      tierPercentages: {
        FLAGSHIP: { '80': 75, '90': 85, '100': 100 },
        MASS: { '80': 70, '90': 80, '100': 95 },
      },
    });

    expect(res.flagship.tierPercentages).toEqual({ '80': 75, '90': 85, '100': 100 });
    expect(res.flagship.threshold80).toBe(75);
    expect(res.flagship.threshold90).toBe(85);
    expect(res.flagship.threshold100).toBe(100);
    expect(res.flagship.activeTier).toBe('80');
    expect(res.flagship.nextTier).toBe('90');
    expect(res.flagship.remainingToNextTier).toBe(10);
    expect(res.flagship.earnedCommission).toBe(75 * 175);

    expect(res.mass.tierPercentages).toEqual({ '80': 70, '90': 80, '100': 95 });
    expect(res.mass.threshold80).toBe(70);
    expect(res.mass.threshold90).toBe(80);
    expect(res.mass.threshold100).toBe(95);
    expect(res.mass.activeTier).toBe('90');
    expect(res.mass.nextTier).toBe('100');
    expect(res.mass.remainingToNextTier).toBe(15);
    expect(res.mass.earnedCommission).toBe(80 * 40);

    // Invalid (non-ascending) tierPercentages safely fall back to 80/90/100
    const fallback = calculateMonthlyCommission(moves, {
      flagshipTarget: 100,
      massTarget: 100,
      tierPercentages: {
        FLAGSHIP: { '80': 90, '90': 80, '100': 100 },
        MASS: { '80': 70, '90': 80, '100': 95 },
      },
    });
    expect(fallback.flagship.tierPercentages).toEqual({ '80': 80, '90': 90, '100': 100 });
    expect(fallback.flagship.activeTier).toBeNull();
  });
});
