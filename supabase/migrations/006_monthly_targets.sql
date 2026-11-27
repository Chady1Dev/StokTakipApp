-- ============================================================================
-- Samsung Stok Asistanı — 006 Aylık Prim Hedefleri (Flagship & Mass)
-- ============================================================================
-- Bu migrasyonu Supabase Dashboard -> SQL Editor üzerinde çalıştırın.
-- Idempotent (tekrar çalıştırılabilir) olarak yazılmıştır.
-- ============================================================================

create table if not exists public.monthly_targets (
  id uuid primary key default gen_random_uuid(),
  store_code text not null,
  month_key text not null check (month_key ~ '^\d{4}-\d{2}$'),
  flagship_target integer not null default 162 check (flagship_target >= 0),
  mass_target integer not null default 200 check (mass_target >= 0),
  updated_at timestamptz not null default now(),
  updated_by text not null default 'Sistem',
  constraint monthly_targets_store_month_key unique (store_code, month_key)
);

alter table public.monthly_targets enable row level security;

drop policy if exists "monthly_targets_select" on public.monthly_targets;
create policy "monthly_targets_select"
  on public.monthly_targets for select
  to authenticated
  using (true);

drop policy if exists "monthly_targets_insert" on public.monthly_targets;
create policy "monthly_targets_insert"
  on public.monthly_targets for insert
  to authenticated
  with check (true);

drop policy if exists "monthly_targets_update" on public.monthly_targets;
create policy "monthly_targets_update"
  on public.monthly_targets for update
  to authenticated
  using (true)
  with check (true);

alter table public.monthly_targets replica identity full;

do $$
begin
  if not exists (
    select 1
      from pg_publication_tables
     where pubname = 'supabase_realtime'
       and schemaname = 'public'
       and tablename = 'monthly_targets'
  ) then
    alter publication supabase_realtime add table public.monthly_targets;
  end if;
end;
$$;
