-- Phase 7: performance + hardening (from Supabase advisors, 2026-12-02)

-- 1) RLS: evaluate auth.uid() once per query, not once per row.
do $$
declare r record;
begin
  for r in
    select tablename from pg_policies where schemaname = 'public' and policyname = 'own_rows'
  loop
    execute format('drop policy own_rows on %I', r.tablename);
    execute format('create policy own_rows on %I for all using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', r.tablename);
  end loop;
end $$;

drop policy own_profile on profiles;
create policy own_profile on profiles for all using (id = (select auth.uid())) with check (id = (select auth.uid()));
drop policy own_audit_read on audit_log;
create policy own_audit_read on audit_log for select using (user_id = (select auth.uid()));
drop policy routes_read on ai_model_routes;
create policy routes_read on ai_model_routes for select using ((select auth.role()) = 'authenticated');

-- 2) Index every single-column foreign key in public that has no covering index.
do $$
declare r record;
begin
  for r in
    select c.conrelid::regclass::text as tbl, a.attname as col
      from pg_constraint c
      join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
     where c.contype = 'f' and c.connamespace = 'public'::regnamespace and array_length(c.conkey, 1) = 1
       and not exists (
         select 1 from pg_index i
          where i.indrelid = c.conrelid and i.indkey[0] = c.conkey[1])
  loop
    execute format('create index if not exists %I on %s (%I)', 'idx_' || replace(r.tbl, 'public.', '') || '_' || r.col, r.tbl, r.col);
  end loop;
end $$;

-- 3) score_snapshots gets a primary key.
alter table score_snapshots add column id bigint generated always as identity primary key;

-- 4) Client error log (free, private alternative to a hosted error tracker).
create table client_errors (
  id         bigint generated always as identity primary key,
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  at         timestamptz not null default now(),
  platform   text not null default '',
  app_version text not null default '',
  route      text not null default '',
  message    text not null check (char_length(message) <= 2000),
  stack      text not null default '' check (char_length(stack) <= 8000)
);
create index on client_errors (user_id, at);
alter table client_errors enable row level security;
create policy own_errors_insert on client_errors for insert with check (user_id = (select auth.uid()));
create policy own_errors_read on client_errors for select using (user_id = (select auth.uid()));
