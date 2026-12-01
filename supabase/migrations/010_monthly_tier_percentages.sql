-- ============================================================================
-- Samsung Stok Asistanı — 010 Aylık Dinamik Yüzdelik Prim Dilimleri
-- ============================================================================
-- Her ay için FLAGSHIP ve MASS kategorilerinin 3 prim baraj yüzdesini
-- (ör. %80 / %90 / %100 veya güncel aylık oranlar) JSONB olarak saklar.
-- ============================================================================

alter table public.monthly_targets
  add column if not exists tier_percentages jsonb;
