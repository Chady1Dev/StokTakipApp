-- ============================================================================
-- Samsung Stok Asistanı — 009 Aylık Dinamik Prim Oran Tablosu
-- ============================================================================
-- Her ay için segment bazlı %80 / %90 / %100 prim oranlarını JSONB olarak saklar.
-- ============================================================================

alter table public.monthly_targets
  add column if not exists commission_rates jsonb;
