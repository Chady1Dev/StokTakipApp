import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => {
  const net = { code: '', message: 'TypeError: Failed to fetch', details: '', hint: '' };
  const db: any = {};
  const reset = () => {
    db.stock_variants = []; db.stock_movements = []; db.monthly_targets = [];
    db.role = 'member'; db.session = { access_token: 't', user: { id: 'u1', email: 'x@y.com', user_metadata: {} } };
    db.fail = () => false; db.loseRpcResponse = 0; db.offline = false; db.delay = null; db.seq = 0; db.has013 = true; db.rpcError = null;
  };
  reset();
  class Q {
    op = 'select'; f: any[] = []; payload: any; one = false; lim = Infinity; off = 0; opts: any = {}; desc = false; gteV = '';
    constructor(public t: string) {}
    select() { return this; }
    upsert(p: any, o: any) { this.op = 'upsert'; this.payload = p; this.opts = o ?? {}; return this; }
    update(p: any) { this.op = 'update'; this.payload = p; return this; }
    delete() { this.op = 'delete'; return this; }
    eq(c: string, v: any) { this.f.push((r: any) => r[c] === v); return this; }
    in(c: string, v: any[]) { this.f.push((r: any) => v.includes(r[c])); return this; }
    gte(c: string, v: string) { this.gteV = v; this.f.push((r: any) => r[c] >= v); return this; }
    lte(c: string, v: string) { this.f.push((r: any) => r[c] <= v); return this; }
    order(_c: string, o: any) { if (o && o.ascending === false) this.desc = true; return this; }
    limit(n: number) { this.lim = n; return this; }
    range(a: number, b: number) { this.off = a; this.lim = b - a + 1; return this; }
    single() { this.one = true; return this; }
    maybeSingle() { this.one = true; return this; }
    async run() {
      if (db.delay) await db.delay(this);
      if (db.offline || db.fail(this.t, this.op)) return { data: null, error: { ...net }, status: 0 };
      const rows = db[this.t]; const m = (r: any) => this.f.every((x) => x(r));
      if (this.op === 'select') {
        let out = rows.filter(m);
        if (this.desc && this.t === 'stock_movements') out = [...out].sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
        return { data: this.one ? { ...out[0] } : out.slice(this.off, this.off + this.lim).map((r: any) => ({ ...r })), error: null };
      }
      if (this.op === 'update') {
        const hit = rows.filter(m); hit.forEach((r: any) => Object.assign(r, this.payload));
        return { data: this.one ? { ...hit[0] } : hit, error: null };
      }
      if (this.op === 'delete') { db[this.t] = rows.filter((r: any) => !m(r)); return { data: null, error: null }; }
      const list = Array.isArray(this.payload) ? this.payload : [this.payload]; const out: any[] = [];
      for (const p of list) {
        const ex = rows.find((r: any) => (p.id && r.id === p.id) || (this.t === 'stock_variants' && r.model === p.model && r.storage === p.storage && r.color_name === p.color_name));
        if (ex) { if (!this.opts.ignoreDuplicates) { Object.assign(ex, p, { id: ex.id }); out.push({ ...ex }); } }
        else { const n = { id: p.id ?? crypto.randomUUID(), ...p }; rows.push(n); out.push({ ...n }); }
      }
      return { data: this.one ? out[0] ?? null : out, error: null };
    }
    then(a: any, b: any) { return this.run().then(a, b); }
  }
  const rpc = async (name: string, a: any) => {
    if (db.offline) return { data: null, error: { ...net }, status: 0 };
    if (name === 'ensure_my_member_profile') {
      return { data: { user_id: 'u1', email: 'x@y.com', full_name: 'X', staff_name: 'Gül', store_code: 'TEKNOSA-SAMSUNG-01', role: db.role, status: 'approved', auth_provider: 'email', created_at: '', updated_at: '', approved_at: null, approved_by: null }, error: null };
    }
    if (db.fail('rpc', name)) return { data: null, error: { ...net }, status: 0 };
    if (db.rpcError) return { data: null, error: db.rpcError };
    if ('p_movement_id' in a && !db.has013) return { data: null, error: { code: 'PGRST202', message: 'Could not find the function' } };
    const v = db.stock_variants.find((r: any) => r.id === a.p_variant_id);
    const dup = a.p_movement_id && db.stock_movements.find((m: any) => m.id === a.p_movement_id);
    if (dup) return { data: { variant: { ...v }, movement: { ...dup } }, error: null };
    const prev = v.quantity; v.quantity = prev + a.p_delta;
    const mv = { id: a.p_movement_id ?? crypto.randomUUID(), store_code: a.p_store_code, variant_id: v.id, model_snapshot: v.model, storage_snapshot: v.storage, color_snapshot: v.color_name, type: a.p_type, delta: a.p_delta, prev_qty: prev, new_qty: v.quantity, barcode_used: null, imei_note: null, staff_name: a.p_staff_name, note: a.p_note, created_at: new Date(Date.now() + db.seq++).toISOString() };
    db.stock_movements.push(mv);
    if (db.loseRpcResponse > 0) { db.loseRpcResponse--; return { data: null, error: { ...net }, status: 0 }; }
    return { data: { variant: { ...v }, movement: mv }, error: null };
  };
  const client = {
    auth: {
      getSession: async () => ({ data: { session: db.session }, error: null }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
      signOut: async () => ({}),
    },
    realtime: { setAuth: async () => {} }, getChannels: () => [], removeChannel: async () => {},
    channel: () => { const c: any = { on: () => c, subscribe: (cb: any) => { setTimeout(() => cb('SUBSCRIBED'), 0); return c; }, track: async () => {}, presenceState: () => ({}) }; return c; },
    from: (t: string) => new Q(t), rpc,
  };
  return { db, reset, client };
});
vi.mock('@supabase/supabase-js', () => ({ createClient: () => h.client }));

import { App } from '../App';
import { MovementsView } from '../components/history/MovementsView';
import { TargetsView } from '../components/targets/TargetsView';
import { getReversalMovementId } from '../utils/movements';
import { calculateMonthlyCommission } from '../utils/commissionEngine';
import { computePeriodSalesReport } from '../utils/salesReportAnalytics';
import { isRetryableSyncError } from '../services/syncService';
import { InventoryProvider, useInventory, type InventoryContextValue } from '../store/InventoryContext';

const STORE = 'TEKNOSA-SAMSUNG-01';
const uid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const vrow = (n: number, q: number, extra: any = {}) => ({ id: uid(n), store_code: STORE, series: 'S Serisi', model: 'Galaxy S26', storage: '256 GB', color_name: ['Siyah', 'Beyaz', 'Mor'][n - 1], color_hex: '#111111', sku_code: null, quantity: q, min_stock: 5, barcodes: [], updated_at: '2026-12-26T10:00:00Z', updated_by: 'Sefa', ...extra });

let ctx: InventoryContextValue;
const Probe = () => { ctx = useInventory(); return null; };
const mount = async (ui = <Probe />) => {
  render(<InventoryProvider><Probe />{ui}</InventoryProvider>);
  await waitFor(() => expect(ctx.syncStatus.state).toBe('synced'));
  await waitFor(() => expect(ctx.memberProfile?.status).toBe('approved'));
  await waitFor(() => expect(ctx.variants.length).toBe(h.db.stock_variants.length));
};
const qty = (n: number) => h.db.stock_variants.find((v: any) => v.id === uid(n))?.quantity;

beforeEach(() => {
  h.reset(); localStorage.clear(); sessionStorage.clear(); window.history.replaceState(null, '', '/');
  localStorage.setItem('stok_clean_epoch_v2', '2026-11-28-zero-reset');
  localStorage.setItem('stok_cloud_config_v1', JSON.stringify({ url: 'https://fake.invalid', anonKey: 'sb_publishable_fake', storeCode: STORE, enabled: true }));
});


const pending = () => JSON.parse(localStorage.getItem('stok_pending_ops_v1') ?? '[]');
const setOnline = (value: boolean) => {
  Object.defineProperty(navigator, 'onLine', { configurable: true, value });
  window.dispatchEvent(new Event(value ? 'online' : 'offline'));
};
afterEach(() => { Object.defineProperty(navigator, 'onLine', { configurable: true, value: true }); });

describe('Uygulama çevrimdışı çalışmaz', () => {
  const openApp = async () => {
    render(<App />);
    await screen.findByText('Toplam Adet');
    await waitFor(() => expect(screen.queryByText('Bağlantı yok')).not.toBeInTheDocument());
  };

  it('internet gidince ekranı kilitler, gelince güncel stokla açar', async () => {
    h.db.stock_variants = [vrow(1, 10)];
    render(<InventoryProvider><Probe /></InventoryProvider>);
    await waitFor(() => expect(ctx.variants[0]?.quantity).toBe(10));
    expect(ctx.isOffline).toBe(false);
    act(() => setOnline(false));
    expect(ctx.isOffline).toBe(true);
    h.db.stock_variants[0].quantity = 6;
    act(() => setOnline(true));
    expect(ctx.isOffline).toBe(true);
    await waitFor(() => expect(ctx.isOffline).toBe(false));
    expect(ctx.variants[0].quantity).toBe(6);
  });

  it('kilit ekranını gösterir ve arkadaki ekranı dokunulmaz yapar', async () => {
    h.db.stock_variants = [vrow(1, 10)];
    await openApp();
    act(() => setOnline(false));
    expect(screen.getByRole('alertdialog', { name: 'Bağlantı yok' })).toBeInTheDocument();
    expect(screen.getByText('Toplam Adet').closest('[inert]')).not.toBeNull();
    act(() => setOnline(true));
    await waitFor(() => expect(screen.queryByText('Bağlantı yok')).not.toBeInTheDocument());
    expect(screen.getByText('Toplam Adet').closest('[inert]')).toBeNull();
  });

  it('internetsiz açılırsa da kilitlidir', () => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: false });
    h.db.offline = true;
    render(<App />);
    expect(screen.getByRole('alertdialog', { name: 'Bağlantı yok' })).toBeInTheDocument();
  });

  it('wifi bağlı ama internet yoksa ilk işlemde kilitler, işlemi saklamaz', async () => {
    h.db.stock_variants = [vrow(1, 10)];
    await openApp();
    render(<InventoryProvider><Probe /></InventoryProvider>);
    await waitFor(() => expect(ctx.syncStatus.state).toBe('synced'));
    h.db.offline = true;
    let saved: unknown;
    await act(async () => { saved = await ctx.adjustStock(uid(1), -1, 'sale'); });
    expect(saved).toBeNull();
    expect(ctx.isOffline).toBe(true);
    expect(pending()).toHaveLength(0);
    h.db.offline = false;
    act(() => ctx.reconnectCloud());
    await waitFor(() => expect(ctx.isOffline).toBe(false));
    expect(ctx.variants[0].quantity).toBe(10);
    expect(qty(1)).toBe(10);
    expect(ctx.lostWriteNotice).toMatch(/kaydedilmemiş olabilir/);
  });

  it('sunucuya ulaşıp yanıtı kaybolan satış ikinci kez gönderilmez', async () => {
    h.db.stock_variants = [vrow(1, 10)];
    await mount();
    h.db.loseRpcResponse = 1;
    await act(async () => { await ctx.adjustStock(uid(1), -1, 'sale'); });
    await act(async () => { await ctx.flushPendingQueue(); });
    expect(qty(1)).toBe(9);
    expect(ctx.variants[0].quantity).toBe(9);
    expect(ctx.movements).toHaveLength(1);
    expect(ctx.undoEntry).toBeNull();
    expect(ctx.lostWriteNotice).not.toBeNull();
  });

  it.each<[string, () => Promise<unknown>]>([
    ['fiyat', () => ctx.batchUpdatePrices([{ variantId: uid(1), teknosaPrice: 50000 }])],
    ['barkod ekleme', () => ctx.bindBarcodeToVariant(uid(1), '8806090000001')],
    ['barkod silme', () => ctx.unbindBarcodeFromVariant(uid(1), '111')],
    ['ürün düzenleme', () => ctx.updateVariant(uid(1), { quantity: 12, minStock: 3 })],
    ['ürün silme', () => ctx.deleteVariant(uid(1))],
    ['model silme', () => ctx.deleteModel('Galaxy S26')],
    ['yeni ürün', () => ctx.addVariant({ series: 'S Serisi', model: 'Galaxy S26', storage: '512 GB', colorName: 'Mor', colorHex: '#111111', quantity: 4, minStock: 5, barcodes: [] })],
    ['sıfırlama', () => ctx.resetAllDataToEmpty()],
  ])('%s kaydedilemezse saklanmaz, buluttaki hali geri gelir', async (_ad, islem) => {
    h.db.stock_variants = [vrow(1, 10, { barcodes: ['111'] })];
    await mount();
    h.db.fail = (_t: string, op: string) => op !== 'select';
    await act(async () => { await islem(); });
    h.db.fail = () => false;
    expect(pending()).toHaveLength(0);
    expect(ctx.lostWriteNotice).not.toBeNull();
    expect(ctx.variants).toHaveLength(1);
    expect(ctx.variants[0]).toMatchObject({ quantity: 10, barcodes: ['111'], minStock: 5 });
    expect(ctx.variants[0].teknosaPrice).toBeUndefined();
  });

  it('kaydedilemeyen hedef eski haline döner', async () => {
    h.db.stock_variants = [vrow(1, 10)];
    await mount();
    const before = ctx.getMonthlyTarget('2026-12').flagshipTarget;
    h.db.fail = (t: string, op: string) => t === 'monthly_targets' && op === 'upsert';
    let res: any;
    await act(async () => { res = await ctx.saveMonthlyTarget('2026-12', before + 50, 10); });
    expect(res.ok).toBe(false);
    expect(ctx.getMonthlyTarget('2026-12').flagshipTarget).toBe(before);
  });

  it('zaman aşımı bağlantı hatası sayılır, veritabanı hatası sayılmaz', () => {
    expect(isRetryableSyncError({ code: '23', message: 'TimeoutError: signal timed out' })).toBe(true);
    expect(isRetryableSyncError({ code: '23505', message: 'duplicate' })).toBe(false);
    expect(isRetryableSyncError({ code: '22P02', message: 'invalid input' })).toBe(false);
  });

  it('uyarı kapatılabilir', async () => {
    h.db.stock_variants = [vrow(1, 10)];
    await mount();
    h.db.loseRpcResponse = 1;
    await act(async () => { await ctx.adjustStock(uid(1), -1, 'sale'); });
    act(() => ctx.dismissSyncError());
    expect(ctx.lostWriteNotice).toBeNull();
  });
});

describe('Eski sürümden kalan kuyruk', () => {
  const op = (kind: string, payload: unknown) =>
    localStorage.setItem('stok_pending_ops_v1', JSON.stringify([{ id: 'eski', storeCode: STORE, kind, createdAt: '', payload }]));
  const cached = { id: uid(1), storeCode: STORE, series: 'S Serisi', model: 'Galaxy S26', storage: '256 GB', colorName: 'Siyah', colorHex: '#111111', quantity: 10, minStock: 5, barcodes: [], teknosaPrice: 100, updatedAt: '', updatedBy: 'Sefa' };

  it('bekleyen satış kaybolmaz', async () => {
    h.db.stock_variants = [vrow(1, 10)];
    op('adjust', { variantId: uid(1), delta: -2, type: 'sale', staffName: 'Gül' });
    await mount();
    await waitFor(() => expect(pending()).toHaveLength(0));
    expect(qty(1)).toBe(8);
  });

  it.each([
    ['upsert', { variant: cached }],
    ['update_fields', { id: uid(1), patch: { teknosaPrice: 100 } }],
  ])('bekleyen %s düzenlemesi stok adedini ezmez', async (kind, payload) => {
    h.db.stock_variants = [vrow(1, 7)];
    op(kind, payload);
    await mount();
    await waitFor(() => expect(pending()).toHaveLength(0));
    expect(qty(1)).toBe(7);
    expect(h.db.stock_variants[0].teknosa_price).toBe(100);
  });
});

const mrow = (n: number, at: string, extra: any = {}) => ({ id: uid(1000 + n), store_code: STORE, variant_id: uid(1), model_snapshot: 'Galaxy S26', storage_snapshot: '256 GB', color_snapshot: 'Siyah', type: 'sale', delta: -1, prev_qty: 5, new_qty: 4, barcode_used: null, imei_note: null, staff_name: 'Sefa', note: null, created_at: at, ...extra });

describe('İade ve sevk geri alma', () => {
  const button = (name: RegExp) => screen.getByRole('button', { name });

  it('toast ile geri alınan satış Geçmiş ekranından tekrar iade edilemez', async () => {
    h.db.stock_variants = [vrow(1, 10)];
    await mount(<MovementsView />);
    await act(async () => { await ctx.adjustStock(uid(1), -1, 'sale'); });
    await act(async () => { await ctx.undoLastAction(); });
    expect(qty(1)).toBe(10);
    expect(screen.getByRole('button', { name: /İade İşlendi/ })).toBeDisabled();
  });

  it('iki cihaz aynı satışı iade ederse stok bir kez artar', async () => {
    h.db.stock_variants = [vrow(1, 9)];
    h.db.stock_movements = [mrow(1, new Date().toISOString())];
    await mount(<MovementsView />);
    const reversal = getReversalMovementId(uid(1001))!;
    await h.client.rpc('adjust_variant_stock', { p_store_code: STORE, p_variant_id: uid(1), p_delta: 1, p_type: 'return', p_staff_name: 'Sefa', p_note: null, p_movement_id: reversal });
    expect(qty(1)).toBe(10);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /İade \/ Geri Al/ })); });
    expect(qty(1)).toBe(10);
    expect(ctx.variants[0].quantity).toBe(10);
  });

  it('başka cihazda iade edilmiş satış burada da iade edilmiş görünür', async () => {
    h.db.stock_variants = [vrow(1, 10)];
    const at = new Date().toISOString();
    h.db.stock_movements = [mrow(1, at), mrow(2, at, { id: getReversalMovementId(uid(1001)), type: 'return', delta: 1 })];
    await mount(<MovementsView />);
    expect(screen.getByRole('button', { name: /İade İşlendi/ })).toBeDisabled();
  });

  it.each([
    ['satış', 'sale', /İade \/ Geri Al/, /İade İşlendi/],
    ['sevk', 'transfer', /Sevki Geri Al/, /Sevk Geri Alındı/],
  ])('%s geri alınınca düğme kapanır ve stok bir kez artar', async (_ad, type, acik, kapali) => {
    h.db.stock_variants = [vrow(1, 9)];
    h.db.stock_movements = [mrow(1, new Date().toISOString(), { type })];
    await mount(<MovementsView />);
    await act(async () => { fireEvent.click(button(acik)); });
    expect(qty(1)).toBe(10);
    expect(button(kapali)).toBeDisabled();
    expect(h.db.stock_movements).toHaveLength(2);
    expect(ctx.movements).toHaveLength(2);
  });

  it('kaydedilemeyen iadede düğme tekrar açılır', async () => {
    h.db.stock_variants = [vrow(1, 9)];
    h.db.stock_movements = [mrow(1, new Date().toISOString())];
    await mount(<MovementsView />);
    h.db.fail = (t: string) => t === 'rpc';
    await act(async () => { fireEvent.click(button(/İade \/ Geri Al/)); });
    expect(qty(1)).toBe(9);
    expect(button(/İade \/ Geri Al/)).toBeEnabled();
  });

  it('yanlışlıkla yapılan iade "Geri Al" ile geri alınabilir', async () => {
    h.db.stock_variants = [vrow(1, 9)];
    h.db.stock_movements = [mrow(1, new Date().toISOString())];
    await mount(<MovementsView />);
    await act(async () => { fireEvent.click(button(/İade \/ Geri Al/)); });
    expect(qty(1)).toBe(10);
    await act(async () => { await ctx.undoLastAction(); });
    expect(qty(1)).toBe(9);
    expect(h.db.stock_movements).toHaveLength(3);
  });

  it('013 uygulanmamış sunucuda satış ve iade çalışmaya devam eder', async () => {
    h.db.has013 = false; h.db.stock_variants = [vrow(1, 10)];
    await mount(<MovementsView />);
    await act(async () => { await ctx.adjustStock(uid(1), -1, 'sale'); });
    expect(qty(1)).toBe(9);
    expect(ctx.movements).toHaveLength(1);
    await act(async () => { fireEvent.click(button(/İade \/ Geri Al/)); });
    expect(qty(1)).toBe(10);
    expect(button(/İade İşlendi/)).toBeDisabled();
  });

  it('geri alınan sevk rapor ve hedeflerde sevk sayılmaz, prim değişmez', () => {
    const base = { storeCode: STORE, variantId: uid(1), modelSnapshot: 'Galaxy S26', storageSnapshot: '256 GB', colorSnapshot: 'Siyah', prevQty: 0, newQty: 0, staffName: 'Sefa', createdAt: new Date().toISOString() };
    const list = [
      { ...base, id: 's', type: 'sale' as const, delta: -3 },
      { ...base, id: 'a', type: 'transfer' as const, delta: -4 },
      { ...base, id: 'c', type: 'transfer' as const, delta: -2 },
      { ...base, id: 'b', type: 'adjust' as const, delta: 4, note: 'Sevk geri alındı' },
      { ...base, id: 'd', type: 'adjust' as const, delta: 9, note: 'Sayım düzeltmesi' },
    ];
    expect(computePeriodSalesReport(list, []).transferredCount).toBe(2);
    const r = calculateMonthlyCommission(list, { flagshipTarget: 10, massTarget: 10 });
    expect(r.transferredExcludedCount).toBe(2);
    expect(r.flagship.netSold).toBe(3);
  });
});

describe('Hedefler ay değişimi', () => {
  it('hızlı ay değişiminde geç gelen yanıt başka ayın satışını göstermez', async () => {
    const now = new Date(); const cur = new Date(now.getFullYear(), now.getMonth(), 5, 12).toISOString();
    h.db.stock_variants = [vrow(1, 10)];
    h.db.stock_movements = [mrow(1, cur, { delta: -7 })];
    const curStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
    let release: () => void = () => {}; const gate = new Promise<void>((r) => { release = r; });
    let armed = false;
    h.db.delay = async (q: any) => { if (armed && q.t === 'stock_movements' && q.gteV === curStart) await gate; };
    await mount(<TargetsView />);
    armed = true;
    fireEvent.click(screen.getByRole('button', { name: /Önceki ay/i }));
    await act(async () => {}); 
    fireEvent.click(screen.getByRole('button', { name: /Sonraki ay/i }));
    await act(async () => {});
    fireEvent.click(screen.getByRole('button', { name: /Önceki ay/i }));
    await act(async () => { await new Promise((r) => setTimeout(r, 30)); });
    expect(document.body.textContent).toContain('0 / 162 adet');
    await act(async () => { release(); await new Promise((r) => setTimeout(r, 30)); });
    expect(document.body.textContent).toContain('0 / 162 adet');
  });
});
