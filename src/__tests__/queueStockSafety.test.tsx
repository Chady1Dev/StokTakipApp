import { act, render, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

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


describe('Kuyruktaki alan güncellemesi stok adedine dokunmaz', () => {
  it('kuyruktaki fiyat güncellemesi başkasının satışının üzerine yazmaz', async () => {
    h.db.stock_variants = [vrow(1, 10)];
    await mount();
    h.db.fail = (t: string, op: string) => t === 'stock_variants' && op === 'update';
    await act(async () => { await ctx.batchUpdatePrices([{ variantId: uid(1), teknosaPrice: 50000 }]); });
    expect(ctx.syncStatus.pendingCount).toBe(1);
    h.db.fail = () => false;
    h.db.stock_variants[0].quantity = 7;
    await act(async () => { await ctx.flushPendingQueue(); });
    expect(qty(1)).toBe(7);
    expect(h.db.stock_variants[0].teknosa_price).toBe(50000);
    expect(ctx.variants[0].quantity).toBe(7);
  });

  it('kuyrukta fiyat silme işlemi kaybolmaz', async () => {
    h.db.stock_variants = [vrow(1, 7, { teknosa_price: 100 })];
    await mount();
    h.db.fail = (_t: string, op: string) => op === 'update';
    await act(async () => { await ctx.batchUpdatePrices([{ variantId: uid(1), teknosaPrice: null }]); });
    h.db.fail = () => false;
    await act(async () => { await ctx.flushPendingQueue(); });
    expect(h.db.stock_variants[0].teknosa_price).toBeNull();
  });

  it.each([
    ['barkod ekleme', () => ctx.bindBarcodeToVariant(uid(1), '8806090000001'), 7],
    ['barkod silme', () => ctx.unbindBarcodeFromVariant(uid(1), '111'), 7],
    ['ürün düzenleme', () => ctx.updateVariant(uid(1), { minStock: 3 }), 7],
    ['adetli ürün düzenleme', () => ctx.updateVariant(uid(1), { quantity: 12 }), 9],
  ])('bağlantı koptuğunda %s aradaki satışı ezmez', async (_ad, islem, beklenen) => {
    h.db.stock_variants = [vrow(1, 10, { barcodes: ['111'] })];
    await mount();
    h.db.fail = (_t: string, op: string) => op === 'update' || op === 'adjust_variant_stock';
    await act(async () => { await islem(); });
    expect(ctx.syncStatus.pendingCount).toBeGreaterThan(0);
    h.db.fail = () => false;
    h.db.stock_variants[0].quantity = 7;
    await act(async () => { await ctx.flushPendingQueue(); });
    expect(ctx.syncStatus.pendingCount).toBe(0);
    expect(qty(1)).toBe(beklenen);
  });
});
