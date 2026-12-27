import type { StockMovement } from '../types/inventory';

/**
 * Bir satışın/sevkin geri alma hareketine her cihazda aynı kimliği verir.
 * İki cihaz aynı satışı geri alırsa sunucu ikincisini tekrar olarak tanır,
 * stok bir kez artar.
 */
export function getReversalMovementId(originalId: string): string | undefined {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(originalId)) {
    return undefined;
  }
  const first = (Number.parseInt(originalId[0], 16) ^ 0x8).toString(16);
  return `${first}${originalId.slice(1).toLowerCase()}`;
}

/** Geri alınan sevkler `adjust` olarak kaydedilir; raporda sevkten düşülmesi gerekir. */
export function isTransferReversal(m: Pick<StockMovement, 'type' | 'delta' | 'note'>): boolean {
  return (
    m.type === 'adjust' &&
    m.delta > 0 &&
    /^(Sevk geri alındı|Geri alındı: Sevk: )/.test(m.note ?? '')
  );
}

/** Satış raporlarında kullanılan hareketler. */
export function isReportMovement(m: StockMovement): boolean {
  return (
    m.type === 'sale' || m.type === 'return' || m.type === 'transfer' || isTransferReversal(m)
  );
}

/** İyimser yerel hareketi sunucu kaydıyla değiştirir (kimlikler aynı olabilir). */
export function reconcileMovement(
  list: StockMovement[],
  localId: string | undefined,
  server: StockMovement
): StockMovement[] {
  let placed = false;
  const next: StockMovement[] = [];
  for (const m of list) {
    if (m.id !== server.id && m.id !== localId) {
      next.push(m);
    } else if (!placed) {
      placed = true;
      next.push(server);
    }
  }
  return next;
}
