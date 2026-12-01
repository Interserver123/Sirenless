-- Phase 2: planner support

-- 1) Fixed weekly blocks (classes, recurring meetings). Sleep is outside day_start..day_end.
create table fixed_blocks (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users(id) on delete cascade,
  title      text not null,
  weekday    smallint not null check (weekday between 0 and 6),  -- 0 = Sunday (JS getDay)
  start_time time not null,
  end_time   time not null,
  active     boolean not null default true,
  check (end_time > start_time)
);
create index on fixed_blocks (user_id, weekday);
alter table fixed_blocks enable row level security;
create policy own_rows on fixed_blocks for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- 2) Plan items per day (routine + quota sessions live here; one-off/deadline also update tasks)
alter table day_plans add column items jsonb not null default '[]'::jsonb;

-- 3) A locked day can't be unlocked, and its items can't be rewritten.
create or replace function fn_day_plan_guard() returns trigger
language plpgsql set search_path = public as $$
begin
  if old.status = 'locked' then
    if new.status <> 'locked' then raise exception 'A locked day plan cannot be unlocked'; end if;
    if new.items is distinct from old.items then raise exception 'A locked day plan cannot be re-planned'; end if;
    new.locked_at := old.locked_at;
  elsif new.status = 'locked' then
    new.locked_at := now();
  end if;
  return new;
end $$;
revoke execute on function fn_day_plan_guard() from public, anon, authenticated;
create trigger trg_day_plan_guard before update on day_plans
  for each row execute function fn_day_plan_guard();

-- 4) Apply an approved scheduler draft. SECURITY INVOKER: RLS still applies.
--    p_plans: [{ "date": "YYYY-MM-DD", "items": [{task_id,start,minutes,reason}], "overflow": [...], "health": {...} }]
create or replace function apply_day_plans(p_plans jsonb) returns int
language plpgsql security invoker set search_path = public as $$
declare d jsonb; it jsonb; n int := 0; v_date date; v_status plan_status;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  perform set_config('app.actor', 'scheduler', true);
  for d in select * from jsonb_array_elements(p_plans) loop
    v_date := (d->>'date')::date;
    select status into v_status from day_plans where user_id = auth.uid() and plan_date = v_date;
    continue when v_status = 'locked';
    for it in select * from jsonb_array_elements(coalesce(d->'items', '[]'::jsonb)) loop
      update tasks t
         set scheduled_date = v_date,
             scheduled_start = (it->>'start')::time,
             status = case when t.status = 'todo' then 'scheduled'::task_status else t.status end
       where t.id = (it->>'task_id')::uuid
         and t.user_id = auth.uid()
         and not t.pinned
         and t.kind in ('one_off', 'deadline', 'habit')
         and t.status in ('todo', 'scheduled');
    end loop;
    insert into day_plans (user_id, plan_date, status, items, overflow, health)
    values (auth.uid(), v_date, 'draft', coalesce(d->'items', '[]'), coalesce(d->'overflow', '[]'), coalesce(d->'health', '{}'))
    on conflict (user_id, plan_date)
    do update set items = excluded.items, overflow = excluded.overflow, health = excluded.health;
    n := n + 1;
  end loop;
  return n;
end $$;
revoke execute on function apply_day_plans(jsonb) from public, anon;
grant execute on function apply_day_plans(jsonb) to authenticated;

-- 5) Quota debt: a new week's ledger row starts with last week's shortfall.
create or replace function fn_quota_carry() returns trigger
language plpgsql security definer set search_path = public as $$
declare prev quota_ledger%rowtype;
begin
  select * into prev from quota_ledger
   where task_id = new.task_id and week_start < new.week_start
   order by week_start desc limit 1;
  if found and new.week_start - prev.week_start = 7 then
    new.carried_in_minutes := greatest(0, prev.quota_minutes + prev.carried_in_minutes - prev.done_minutes);
  end if;
  return new;
end $$;
revoke execute on function fn_quota_carry() from public, anon, authenticated;
create trigger trg_quota_carry before insert on quota_ledger
  for each row execute function fn_quota_carry();
