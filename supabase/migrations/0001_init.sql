-- Guardian v1 initial schema
-- Principles enforced here:
--   * every table has user_id + RLS (multi-user ready)
--   * progress logged only via progress_events (leaf truth); key_results.current_value maintained by trigger
--   * proof-of-work: focus-required tasks can't be 'done' without enough completed session minutes
--   * pre-commitment: block_rules take effect after 24h, never hard-deleted, frozen during active sessions
--   * scores computed only by SQL (fn_compute_snapshot)

-- gen_random_uuid() is core in Postgres 13+; no extension needed.

-- ───────────────────────── Enums ─────────────────────────
create type goal_level      as enum ('year','half','month','week');
create type goal_status     as enum ('active','paused','done','abandoned');
create type expected_curve  as enum ('linear','back_loaded','front_loaded');
create type kr_type         as enum ('numeric','milestone','binary');
create type kr_auto_source  as enum ('none','clients_won','revenue','syllabus','resource','focus_minutes');
create type task_kind       as enum ('routine','deadline','quota','habit','one_off');
create type task_intent     as enum ('maintain','grow');
create type task_status     as enum ('todo','scheduled','in_progress','done','dropped');
create type actor_kind      as enum ('user','scheduler','ai','system');
create type reason_category as enum ('fatigue','client_urgent','distraction','unrealistic_plan','health','external','other');
create type session_status  as enum ('active','completed','broken','tampered');
create type device_platform as enum ('android','windows','web');
create type guardian_level  as enum ('none','accessibility','device_owner','service');
create type tamper_kind     as enum ('heartbeat_lost','accessibility_disabled','app_killed','service_stopped','admin_login','clock_change','other');
create type block_kind      as enum ('app','domain','url_pattern','process');
create type block_scope     as enum ('session','schedule','always');
create type media_status    as enum ('pending','approved','rejected');
create type habit_polarity  as enum ('build','break');
create type habit_log_status as enum ('done','minimal','missed','relapse');
create type client_status   as enum ('lead','active','paused','churned');
create type work_status     as enum ('planned','active','done','cancelled');
create type resource_kind   as enum ('book','course','topic','video');
create type review_period   as enum ('day','week','month','half','year');
create type plan_status     as enum ('draft','locked');
create type progress_source as enum ('session','manual','auto');

-- ───────────────────────── Identity ─────────────────────────
create table profiles (
  id                      uuid primary key references auth.users(id) on delete cascade,
  display_name            text not null default '',
  timezone                text not null default 'Asia/Dhaka',
  daily_capacity_minutes  int  not null default 360 check (daily_capacity_minutes between 0 and 1440),
  day_start               time not null default '07:00',
  day_end                 time not null default '23:00',
  settings                jsonb not null default '{}'::jsonb,  -- score weights, ai_budget_usd, coach tone, etc.
  context_summary         text not null default '',             -- compact AI context, regenerated on change
  created_at              timestamptz not null default now()
);

create table devices (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references auth.users(id) on delete cascade,
  platform        device_platform not null,
  name            text not null,
  push_token      text,
  guardian        guardian_level not null default 'none',
  last_seen_at    timestamptz,
  created_at      timestamptz not null default now()
);

-- ───────────────────────── Goals ─────────────────────────
create table visions (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  title       text not null,
  description text not null default '',
  target_year int,
  created_at  timestamptz not null default now()
);

create table life_areas (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users(id) on delete cascade,
  name       text not null,
  weight     numeric(4,3) not null check (weight >= 0 and weight <= 1),
  color      text not null default '#3b82f6',
  sort       int  not null default 0,
  archived   boolean not null default false,
  unique (user_id, name)
);

create table goals (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  area_id     uuid not null references life_areas(id) on delete restrict,
  vision_id   uuid references visions(id) on delete set null,
  parent_id   uuid references goals(id) on delete restrict,
  level       goal_level not null,
  title       text not null,
  description text not null default '',
  start_date  date not null,
  end_date    date not null,
  weight      numeric(5,2) not null default 1 check (weight > 0),
  curve       expected_curve not null default 'linear',
  status      goal_status not null default 'active',
  pinned      boolean not null default false,
  created_by  actor_kind not null default 'user',
  created_at  timestamptz not null default now(),
  check (end_date >= start_date)
);
create index on goals (user_id, status, start_date, end_date);
create index on goals (parent_id);

create table key_results (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users(id) on delete cascade,
  goal_id       uuid not null references goals(id) on delete cascade,
  title         text not null,
  type          kr_type not null default 'numeric',
  unit          text not null default '',
  start_value   numeric not null default 0,
  target_value  numeric not null,
  current_value numeric not null default 0,   -- maintained ONLY by trigger from progress_events
  weight        numeric(5,2) not null default 1 check (weight > 0),
  auto_source   kr_auto_source not null default 'none',
  auto_filter   jsonb not null default '{}'::jsonb,  -- e.g. {"course_id": "..."} / {"resource_id": "..."}
  created_at    timestamptz not null default now(),
  check (target_value <> start_value)
);
create index on key_results (goal_id);

create table progress_events (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  kr_id       uuid not null references key_results(id) on delete cascade,
  delta       numeric not null,
  source      progress_source not null,
  session_id  uuid,   -- fk added after focus_sessions exists
  note        text not null default '',
  occurred_at timestamptz not null default now()
);
create index on progress_events (kr_id, occurred_at);

-- ───────────────────────── Work / Study / Resources ─────────────────────────
create table clients (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users(id) on delete cascade,
  name          text not null,
  country       text not null default '',
  industry      text not null default '',
  status        client_status not null default 'lead',
  won_at        date,
  monthly_value numeric(12,2) not null default 0,
  currency      text not null default 'USD',
  notes         text not null default '',
  created_at    timestamptz not null default now()
);

create table projects (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references auth.users(id) on delete cascade,
  client_id       uuid not null references clients(id) on delete cascade,
  name            text not null,
  service         text not null default '',
  start_date      date,
  end_date        date,
  status          work_status not null default 'active',
  monthly_revenue numeric(12,2) not null default 0
);

create table deliverables (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users(id) on delete cascade,
  project_id uuid not null references projects(id) on delete cascade,
  title      text not null,
  due_date   date,
  status     work_status not null default 'planned'
);

create table courses (
  id        uuid primary key default gen_random_uuid(),
  user_id   uuid not null references auth.users(id) on delete cascade,
  code      text not null default '',
  name      text not null,
  semester  text not null default '',
  exam_date date,
  credit    numeric(3,1)
);

create table syllabus_items (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  course_id   uuid not null references courses(id) on delete cascade,
  title       text not null,
  sort        int not null default 0,
  est_minutes int not null default 60 check (est_minutes > 0),
  done_at     timestamptz
);
create index on syllabus_items (course_id, sort);

create table resources (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  kind        resource_kind not null,
  title       text not null,
  unit_name   text not null default 'pages',
  total_units numeric not null check (total_units > 0),
  done_units  numeric not null default 0 check (done_units >= 0),
  area_id     uuid references life_areas(id) on delete set null,
  created_at  timestamptz not null default now()
);

-- ───────────────────────── Tasks & planning ─────────────────────────
create table tasks (
  id                   uuid primary key default gen_random_uuid(),
  user_id              uuid not null references auth.users(id) on delete cascade,
  area_id              uuid not null references life_areas(id) on delete restrict,
  goal_id              uuid references goals(id) on delete set null,
  kr_id                uuid references key_results(id) on delete set null,
  deliverable_id       uuid references deliverables(id) on delete set null,
  syllabus_item_id     uuid references syllabus_items(id) on delete set null,
  title                text not null,
  kind                 task_kind not null default 'one_off',
  intent               task_intent not null default 'grow',
  requires_focus       boolean not null default true,
  effort               smallint not null default 3 check (effort between 1 and 5),
  estimate_minutes     int check (estimate_minutes > 0),
  min_session_minutes  int not null default 60 check (min_session_minutes > 0),
  quota_minutes_week   int check (quota_minutes_week > 0),      -- kind = quota
  sessions_per_week    smallint check (sessions_per_week between 1 and 7),
  recurrence           text,                                     -- RRULE for routine
  due_date             date,
  scheduled_date       date,
  scheduled_start      time,
  status               task_status not null default 'todo',
  pinned               boolean not null default false,
  reschedule_count     int not null default 0,
  drop_reason          text,
  drop_category        reason_category,
  completed_at         timestamptz,
  created_by           actor_kind not null default 'user',
  created_at           timestamptz not null default now(),
  check (kind <> 'quota' or quota_minutes_week is not null),
  check (kind <> 'deadline' or due_date is not null),
  check (status <> 'dropped' or drop_reason is not null)
);
create index on tasks (user_id, scheduled_date);
create index on tasks (user_id, status);

create table quota_ledger (
  id                  uuid primary key default gen_random_uuid(),
  user_id             uuid not null references auth.users(id) on delete cascade,
  task_id             uuid not null references tasks(id) on delete cascade,
  week_start          date not null,
  quota_minutes       int not null,
  carried_in_minutes  int not null default 0,
  done_minutes        int not null default 0,
  unique (task_id, week_start)
);

create table day_plans (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users(id) on delete cascade,
  plan_date  date not null,
  status     plan_status not null default 'draft',
  locked_at  timestamptz,
  summary    text not null default '',
  overflow   jsonb not null default '[]'::jsonb,   -- tasks that didn't fit
  health     jsonb not null default '{}'::jsonb,   -- plan-health findings
  unique (user_id, plan_date)
);

-- ───────────────────────── Focus sessions ─────────────────────────
create table focus_sessions (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null references auth.users(id) on delete cascade,
  task_id           uuid references tasks(id) on delete set null,
  started_device_id uuid references devices(id) on delete set null,
  planned_minutes   int not null check (planned_minutes between 5 and 360),
  started_at        timestamptz not null default now(),
  ended_at          timestamptz,
  status            session_status not null default 'active',
  actual_minutes    int not null default 0,
  units_done        numeric not null default 0,
  output_note       text not null default '',
  exit_requested_at timestamptz,          -- emergency exit: must wait 3 min
  exit_reason       text
);
-- only one active session per user
create unique index one_active_session on focus_sessions (user_id) where status = 'active';
create index on focus_sessions (user_id, started_at);

alter table progress_events
  add constraint progress_events_session_fk foreign key (session_id) references focus_sessions(id) on delete set null;

create table session_devices (
  session_id        uuid not null references focus_sessions(id) on delete cascade,
  device_id         uuid not null references devices(id) on delete cascade,
  user_id           uuid not null references auth.users(id) on delete cascade,
  joined_at         timestamptz not null default now(),
  last_heartbeat_at timestamptz not null default now(),
  enforcement_ok    boolean not null default true,
  primary key (session_id, device_id)
);

create table tamper_events (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  session_id  uuid references focus_sessions(id) on delete set null,
  device_id   uuid references devices(id) on delete set null,
  kind        tamper_kind not null,
  detail      text not null default '',
  detected_at timestamptz not null default now()
);

create table distraction_notes (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users(id) on delete cascade,
  session_id uuid references focus_sessions(id) on delete set null,
  body       text not null,
  resolved   boolean not null default false,
  created_at timestamptz not null default now()
);

create table media_requests (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references auth.users(id) on delete cascade,
  session_id      uuid references focus_sessions(id) on delete set null,
  task_id         uuid references tasks(id) on delete set null,
  url             text not null,
  video_id        text,
  title           text,
  reason          text not null check (char_length(reason) >= 20),
  status          media_status not null default 'pending',
  decided_by      actor_kind,
  watched_seconds int not null default 0,
  created_at      timestamptz not null default now()
);

-- ───────────────────────── Guardian rules ─────────────────────────
create table block_rules (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users(id) on delete cascade,
  kind         block_kind not null,
  value        text not null,                 -- package name / domain / pattern / process exe
  platform     device_platform,               -- null = all
  scope        block_scope not null default 'session',
  schedule     jsonb,                         -- for scope=schedule: [{"days":[0..6],"from":"23:00","to":"07:00"}]
  daily_budget_minutes int,                   -- optional allowance outside sessions
  active_from  timestamptz not null default now(),
  active_until timestamptz,
  created_at   timestamptz not null default now()
);
create index on block_rules (user_id, active_from);

create table urge_events (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  device_id   uuid references devices(id) on delete set null,
  session_id  uuid references focus_sessions(id) on delete set null,
  target      text not null,
  allowed     boolean not null default false,  -- true = consumed budget
  occurred_at timestamptz not null default now()
);
create index on urge_events (user_id, occurred_at);

-- ───────────────────────── Habits ─────────────────────────
create table habits (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references auth.users(id) on delete cascade,
  area_id          uuid references life_areas(id) on delete set null,
  kr_id            uuid references key_results(id) on delete set null,
  title            text not null,
  polarity         habit_polarity not null default 'build',
  identity         text not null default '',   -- "I am someone who ..."
  cue_time         time,
  cue_place        text not null default '',
  stack_after      text not null default '',
  two_min_version  text not null default '',
  target_per_week  smallint not null default 7 check (target_per_week between 1 and 7),
  trigger_note     text not null default '',   -- break habits: what triggers it
  replacement      text not null default '',   -- break habits: what to do instead
  archived         boolean not null default false,
  created_at       timestamptz not null default now()
);

create table habit_logs (
  id        uuid primary key default gen_random_uuid(),
  user_id   uuid not null references auth.users(id) on delete cascade,
  habit_id  uuid not null references habits(id) on delete cascade,
  log_date  date not null,
  status    habit_log_status not null,
  note      text not null default '',
  unique (habit_id, log_date)
);

-- ───────────────────────── Reflection & analytics ─────────────────────────
create table reviews (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users(id) on delete cascade,
  period        review_period not null,
  period_start  date not null,
  wins          text not null default '',
  misses        text not null default '',
  reasons       reason_category[] not null default '{}',
  lesson        text not null default '',
  ai_summary    text not null default '',
  created_at    timestamptz not null default now(),
  unique (user_id, period, period_start)
);

create table score_snapshots (
  user_id      uuid not null references auth.users(id) on delete cascade,
  snap_date    date not null,
  area_id      uuid references life_areas(id) on delete cascade,  -- null = overall
  pace         numeric,
  execution    numeric,
  consistency  numeric,
  alignment    numeric,
  grow_share   numeric,
  penalty      numeric not null default 0,
  score        numeric,
  unique nulls not distinct (user_id, snap_date, area_id)
);

create table audit_log (
  id         bigint generated always as identity primary key,
  user_id    uuid not null,
  table_name text not null,
  row_id     uuid,
  action     text not null,
  actor      actor_kind not null default 'user',
  before     jsonb,
  after      jsonb,
  at         timestamptz not null default now()
);
create index on audit_log (user_id, at);

-- ───────────────────────── AI ─────────────────────────
create table ai_model_routes (
  task_key     text primary key,
  model_chain  text[] not null,
  max_tokens   int not null default 1024,
  temperature  numeric not null default 0.3,
  notes        text not null default ''
);

create table ai_logs (
  id            bigint generated always as identity primary key,
  user_id       uuid not null references auth.users(id) on delete cascade,
  task_key      text not null,
  model         text not null,
  input_tokens  int not null default 0,
  output_tokens int not null default 0,
  cost_usd      numeric(10,6) not null default 0,
  latency_ms    int,
  ok            boolean not null,
  error         text,
  at            timestamptz not null default now()
);
create index on ai_logs (user_id, at);

-- Placeholder model ids: verify exact slugs + prices on openrouter.ai before go-live.
insert into ai_model_routes (task_key, model_chain, max_tokens, notes) values
  ('onboarding_interview', array['anthropic/claude-sonnet-5.5','google/gemini-flash'], 2048, 'rare, deep'),
  ('monthly_plan',         array['anthropic/claude-sonnet-5.5','google/gemini-flash'], 3000, 'rare, deep'),
  ('weekly_review',        array['anthropic/claude-sonnet-5.5','google/gemini-flash'], 2000, 'weekly'),
  ('coach_chat',           array['deepseek/deepseek-flash','google/gemini-flash'],       800, 'daily, cheap'),
  ('quick_add_fallback',   array['deepseek/deepseek-flash'],                             300, 'only if local parser fails'),
  ('media_check_fallback', array['deepseek/deepseek-flash'],                             150, 'only if rule check ambiguous'),
  ('daily_summary',        array['deepseek/deepseek-flash'],                             200, '2-line summary'),
  ('syllabus_extract',     array['google/gemini-flash'],                                4000, 'long context, one-off');

-- ═════════════════════════ Functions & triggers ═════════════════════════

-- Recompute KR current_value from leaf events
create or replace function fn_recalc_kr() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_kr uuid := coalesce(new.kr_id, old.kr_id);
begin
  perform set_config('app.kr_recalc', 'on', true);
  update key_results k
     set current_value = k.start_value + coalesce((select sum(delta) from progress_events where kr_id = v_kr), 0)
   where k.id = v_kr;
  perform set_config('app.kr_recalc', 'off', true);
  return null;
end $$;
create trigger trg_progress_recalc after insert or update or delete on progress_events
  for each row execute function fn_recalc_kr();

-- Block direct writes to current_value
create or replace function fn_guard_kr_value() returns trigger
language plpgsql as $$
begin
  if new.current_value is distinct from old.current_value
     and coalesce(current_setting('app.kr_recalc', true), 'off') <> 'on' then
    raise exception 'current_value is derived; insert a progress_event instead';
  end if;
  if new.start_value is distinct from old.start_value then
    new.current_value := new.start_value + coalesce((select sum(delta) from progress_events where kr_id = new.id), 0);
  end if;
  return new;
end $$;
create trigger trg_guard_kr before update on key_results
  for each row execute function fn_guard_kr_value();

create or replace function fn_init_kr() returns trigger language plpgsql as $$
begin new.current_value := new.start_value; return new; end $$;
create trigger trg_init_kr before insert on key_results
  for each row execute function fn_init_kr();

-- Proof of work: focus tasks need session minutes
create or replace function fn_task_proof_of_work() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_minutes int; v_required int;
begin
  if new.status = 'done' and old.status is distinct from 'done' then
    if new.requires_focus then
      select coalesce(sum(actual_minutes), 0) into v_minutes
        from focus_sessions where task_id = new.id and status = 'completed';
      v_required := greatest(25, ceil(coalesce(new.estimate_minutes, 25) * 0.8));
      if v_minutes < v_required then
        raise exception 'Task requires % focus minutes, has %', v_required, v_minutes
          using errcode = 'P0001';
      end if;
    end if;
    new.completed_at := coalesce(new.completed_at, now());
  end if;
  -- only count as a reschedule if the original day had already arrived (scheduler re-drafts of future days don't count)
  if new.scheduled_date is distinct from old.scheduled_date and old.scheduled_date is not null
     and old.scheduled_date <= current_date then
    new.reschedule_count := old.reschedule_count + 1;
  end if;
  return new;
end $$;
create trigger trg_task_pow before update on tasks
  for each row execute function fn_task_proof_of_work();

-- Session completion → progress events + quota ledger
create or replace function fn_session_complete() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_kr key_results%rowtype; v_task tasks%rowtype; v_week date;
begin
  new.started_at := old.started_at;                 -- no back-dating
  if old.status <> 'active' then new.task_id := old.task_id; end if;  -- can't move minutes to another task later
  if new.status = 'completed' and old.status = 'active' then
    new.ended_at := now();   -- server time only; minutes can't be forged
    new.actual_minutes := least(new.planned_minutes * 2,
      floor(extract(epoch from (new.ended_at - new.started_at)) / 60)::int);
    if new.task_id is not null then
      select * into v_task from tasks where id = new.task_id;
      if v_task.kr_id is not null then
        select * into v_kr from key_results where id = v_task.kr_id;
        if v_kr.auto_source = 'focus_minutes' then
          insert into progress_events (user_id, kr_id, delta, source, session_id)
          values (new.user_id, v_kr.id, new.actual_minutes, 'session', new.id);
        elsif new.units_done > 0 and v_kr.auto_source = 'none' then
          insert into progress_events (user_id, kr_id, delta, source, session_id)
          values (new.user_id, v_kr.id, new.units_done, 'session', new.id);
        end if;
      end if;
      if v_task.kind = 'quota' then
        v_week := date_trunc('week', new.started_at)::date;
        insert into quota_ledger (user_id, task_id, week_start, quota_minutes, done_minutes)
        values (new.user_id, v_task.id, v_week, v_task.quota_minutes_week, new.actual_minutes)
        on conflict (task_id, week_start)
        do update set done_minutes = quota_ledger.done_minutes + excluded.done_minutes;
      end if;
    end if;
  elsif new.status = 'broken' and old.status = 'active' then
    if new.exit_requested_at is null or now() - new.exit_requested_at < interval '3 minutes' then
      raise exception 'Emergency exit requires a 3-minute wait after request';
    end if;
    if coalesce(char_length(new.exit_reason), 0) < 10 then
      raise exception 'Emergency exit requires a reason (min 10 chars)';
    end if;
    new.ended_at := coalesce(new.ended_at, now());
  elsif old.status <> 'active' and new.status <> old.status then
    raise exception 'Session status is final once ended';
  end if;
  return new;
end $$;
create trigger trg_session_complete before update on focus_sessions
  for each row execute function fn_session_complete();

-- Sessions always start now, active, with zero minutes (no back-dating)
create or replace function fn_session_insert() returns trigger language plpgsql as $$
begin
  new.started_at := now(); new.status := 'active'; new.ended_at := null;
  new.actual_minutes := 0; new.exit_requested_at := null;
  return new;
end $$;
create trigger trg_session_insert before insert on focus_sessions
  for each row execute function fn_session_insert();

-- Tamper detector (run every minute via pg_cron, see 0002_cron.sql)
create or replace function fn_detect_tamper() returns int
language plpgsql security definer set search_path = public as $$
declare r record; n int := 0;
begin
  for r in
    select sd.session_id, sd.device_id, fs.user_id
      from session_devices sd join focus_sessions fs on fs.id = sd.session_id
     where fs.status = 'active' and sd.last_heartbeat_at < now() - interval '3 minutes'
  loop
    insert into tamper_events (user_id, session_id, device_id, kind, detail)
    values (r.user_id, r.session_id, r.device_id, 'heartbeat_lost', 'no heartbeat for 3+ minutes');
    update focus_sessions set status = 'tampered', ended_at = now()
     where id = r.session_id and status = 'active';
    n := n + 1;
  end loop;
  return n;
end $$;

-- Pre-commitment on block rules
create or replace function fn_block_rules_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_user uuid := coalesce(new.user_id, old.user_id);
begin
  if exists (select 1 from focus_sessions where user_id = v_user and status = 'active') then
    raise exception 'Block rules are frozen during an active focus session';
  end if;
  if tg_op = 'DELETE' then
    raise exception 'Block rules cannot be deleted; set active_until (takes effect after 24h)';
  elsif tg_op = 'INSERT' then
    new.active_from := greatest(coalesce(new.active_from, now()), now());
    -- new rules that STRENGTHEN blocking may start immediately; nothing to delay
    return new;
  else
    if new.kind <> old.kind or new.value <> old.value or new.scope <> old.scope
       or new.platform is distinct from old.platform
       or new.schedule is distinct from old.schedule
       or new.daily_budget_minutes is distinct from old.daily_budget_minutes then
      raise exception 'Block rules are immutable; retire (active_until) and create a new one';
    end if;
    if new.active_until is distinct from old.active_until then
      if new.active_until is null or new.active_until < now() + interval '24 hours' then
        raise exception 'Retiring a block rule takes effect no sooner than 24h from now';
      end if;
    end if;
    if new.active_from <> old.active_from then
      raise exception 'active_from cannot change';
    end if;
    return new;
  end if;
end $$;
create trigger trg_block_rules_guard before insert or update or delete on block_rules
  for each row execute function fn_block_rules_guard();

-- Automations: clients won → KR
create or replace function fn_auto_clients() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.won_at is not null and (tg_op = 'INSERT' or old.won_at is null) then
    insert into progress_events (user_id, kr_id, delta, source, note)
    select new.user_id, k.id, 1, 'auto', 'client won: ' || new.name
      from key_results k join goals g on g.id = k.goal_id
     where k.user_id = new.user_id and k.auto_source = 'clients_won'
       and new.won_at between g.start_date and g.end_date;
  end if;
  return null;
end $$;
create trigger trg_auto_clients after insert or update on clients
  for each row execute function fn_auto_clients();

-- Automations: syllabus item done → KR (auto_filter.course_id)
create or replace function fn_auto_syllabus() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_delta int;
begin
  v_delta := case when new.done_at is not null and old.done_at is null then 1
                  when new.done_at is null and old.done_at is not null then -1 else 0 end;
  if v_delta <> 0 then
    insert into progress_events (user_id, kr_id, delta, source, note)
    select new.user_id, k.id, v_delta, 'auto', 'syllabus: ' || new.title
      from key_results k
     where k.user_id = new.user_id and k.auto_source = 'syllabus'
       and k.auto_filter->>'course_id' = new.course_id::text;
  end if;
  return null;
end $$;
create trigger trg_auto_syllabus after update on syllabus_items
  for each row execute function fn_auto_syllabus();

-- Automations: resource progress → KR (auto_filter.resource_id)
create or replace function fn_auto_resource() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.done_units <> old.done_units then
    insert into progress_events (user_id, kr_id, delta, source, note)
    select new.user_id, k.id, new.done_units - old.done_units, 'auto', 'resource: ' || new.title
      from key_results k
     where k.user_id = new.user_id and k.auto_source = 'resource'
       and k.auto_filter->>'resource_id' = new.id::text;
  end if;
  return null;
end $$;
create trigger trg_auto_resource after update on resources
  for each row execute function fn_auto_resource();

-- Generic audit trigger
create or replace function fn_audit() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_actor actor_kind := coalesce(nullif(current_setting('app.actor', true), ''), 'user')::actor_kind;
begin
  insert into audit_log (user_id, table_name, row_id, action, actor, before, after)
  values (coalesce(new.user_id, old.user_id), tg_table_name,
          coalesce(new.id, old.id), tg_op, v_actor,
          case when tg_op <> 'INSERT' then to_jsonb(old) end,
          case when tg_op <> 'DELETE' then to_jsonb(new) end);
  return null;
end $$;
create trigger trg_audit_goals  after insert or update or delete on goals        for each row execute function fn_audit();
create trigger trg_audit_krs    after insert or update or delete on key_results  for each row execute function fn_audit();
create trigger trg_audit_tasks  after insert or update or delete on tasks        for each row execute function fn_audit();
create trigger trg_audit_plans  after insert or update or delete on day_plans    for each row execute function fn_audit();
create trigger trg_audit_blocks after insert or update on block_rules            for each row execute function fn_audit();

-- ───────────────────────── Scoring ─────────────────────────
create or replace function fn_expected_fraction(p_start date, p_end date, p_curve expected_curve, p_on date)
returns numeric language sql immutable as $$
  select case
    when p_end <= p_start then 1
    else (
      with t as (select least(1, greatest(0, (p_on - p_start)::numeric / (p_end - p_start))) as x)
      select case p_curve
        when 'linear'       then x
        when 'back_loaded'  then x * x
        when 'front_loaded' then sqrt(x)
      end from t)
  end
$$;

create or replace function fn_kr_progress(p_start numeric, p_target numeric, p_current numeric)
returns numeric language sql immutable as $$
  select least(1, greatest(0, (p_current - p_start) / nullif(p_target - p_start, 0)))
$$;

-- pace is null during the first 10% of a period (grace)
create or replace function fn_pace(p_progress numeric, p_expected numeric)
returns numeric language sql immutable as $$
  select case when p_expected < 0.10 then null else p_progress / p_expected end
$$;

create or replace view v_goal_status with (security_invoker = true) as
select g.id, g.user_id, g.area_id, g.level, g.title, g.start_date, g.end_date, g.weight, g.status,
       sum(k.weight * fn_kr_progress(k.start_value, k.target_value, k.current_value)) / nullif(sum(k.weight), 0) as progress,
       fn_expected_fraction(g.start_date, g.end_date, g.curve, current_date) as expected
  from goals g left join key_results k on k.goal_id = g.id
 group by g.id;

create or replace function fn_compute_snapshot(p_user uuid, p_date date)
returns void language plpgsql security definer set search_path = public as $$
declare
  s jsonb;
  w_pace numeric; w_exec numeric; w_cons numeric;
  a record;
  v_pace numeric; v_exec numeric; v_cons numeric; v_align numeric; v_grow numeric;
  v_score numeric; v_num numeric; v_den numeric;
  v_tot_w numeric := 0; v_tot numeric := 0; v_penalty numeric;
  v_from date := p_date - 6;
begin
  select settings into s from profiles where id = p_user;
  w_pace := coalesce((s->>'w_pace')::numeric, 0.55);
  w_exec := coalesce((s->>'w_execution')::numeric, 0.25);
  w_cons := coalesce((s->>'w_consistency')::numeric, 0.20);

  delete from score_snapshots where user_id = p_user and snap_date = p_date;

  for a in select id, weight from life_areas where user_id = p_user and not archived loop
    -- pace: weighted avg over active goals in area
    select sum(g.weight * fn_pace(gp.progress, fn_expected_fraction(g.start_date, g.end_date, g.curve, p_date)))
           / nullif(sum(g.weight) filter (where fn_pace(gp.progress, fn_expected_fraction(g.start_date, g.end_date, g.curve, p_date)) is not null), 0)
      into v_pace
      from goals g
      join lateral (
        select sum(k.weight * fn_kr_progress(k.start_value, k.target_value, k.current_value)) / nullif(sum(k.weight), 0) as progress
          from key_results k where k.goal_id = g.id
      ) gp on true
     where g.user_id = p_user and g.area_id = a.id and g.status = 'active'
       and p_date between g.start_date and g.end_date and gp.progress is not null;

    -- execution: planned tasks in 7-day window
    select sum(case when t.status = 'done' then t.effort * case when t.goal_id is not null or t.kr_id is not null then 1.5 else 1 end else 0 end)
           / nullif(sum(t.effort * case when t.goal_id is not null or t.kr_id is not null then 1.5 else 1 end), 0)
      into v_exec
      from tasks t
     where t.user_id = p_user and t.area_id = a.id and t.scheduled_date between v_from and p_date;

    -- consistency: build-habit adherence in window
    -- (habits exist but no logs → 0; no habits → null)
    -- NOTE: least() ignores NULLs, so guard explicitly
    select case when x is null then null else least(1, x) end into v_cons from (
    select coalesce(sum(case l.status when 'done' then 1 when 'minimal' then 0.5 else 0 end), 0)
           / nullif((select sum(h2.target_per_week) from habits h2
                      where h2.user_id = p_user and h2.area_id = a.id and not h2.archived and h2.polarity = 'build'), 0) as x
      from habits h join habit_logs l on l.habit_id = h.id
     where h.user_id = p_user and h.area_id = a.id and h.polarity = 'build'
       and l.log_date between v_from and p_date) c;

    -- alignment & grow share from completed session minutes
    select sum(fs.actual_minutes) filter (where t.goal_id is not null or t.kr_id is not null)::numeric / nullif(sum(fs.actual_minutes), 0),
           sum(fs.actual_minutes) filter (where t.intent = 'grow')::numeric / nullif(sum(fs.actual_minutes), 0)
      into v_align, v_grow
      from focus_sessions fs join tasks t on t.id = fs.task_id
     where fs.user_id = p_user and t.area_id = a.id and fs.status = 'completed'
       and fs.started_at::date between v_from and p_date;

    v_num := coalesce(w_pace * least(v_pace, 1.2) / 1.2, 0)
           + coalesce(w_exec * v_exec, 0)
           + coalesce(w_cons * v_cons, 0);
    v_den := case when v_pace is not null then w_pace else 0 end
           + case when v_exec is not null then w_exec else 0 end
           + case when v_cons is not null then w_cons else 0 end;
    v_score := case when v_den > 0 then round(100 * v_num / v_den, 1) end;

    insert into score_snapshots (user_id, snap_date, area_id, pace, execution, consistency, alignment, grow_share, score)
    values (p_user, p_date, a.id, v_pace, v_exec, v_cons, v_align, v_grow, v_score);

    if v_score is not null then
      v_tot := v_tot + a.weight * v_score;
      v_tot_w := v_tot_w + a.weight;
    end if;
  end loop;

  select least(30, coalesce(sum(case status when 'tampered' then 5 when 'broken' then 3 else 0 end), 0))
    into v_penalty
    from focus_sessions
   where user_id = p_user and status in ('broken','tampered') and started_at::date between v_from and p_date;

  insert into score_snapshots (user_id, snap_date, area_id, penalty, score)
  values (p_user, p_date, null, v_penalty,
          case when v_tot_w > 0 then greatest(0, round(v_tot / v_tot_w - v_penalty, 1)) end);
end $$;

-- ───────────────────────── RLS ─────────────────────────
do $$
declare t text;
begin
  foreach t in array array[
    'devices','visions','life_areas','goals','key_results','progress_events','clients','projects',
    'deliverables','courses','syllabus_items','resources','tasks','quota_ledger','day_plans',
    'focus_sessions','session_devices','tamper_events','distraction_notes','media_requests',
    'block_rules','urge_events','habits','habit_logs','reviews','score_snapshots','ai_logs']
  loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy own_rows on %I for all using (user_id = auth.uid()) with check (user_id = auth.uid())', t);
  end loop;
end $$;

alter table profiles enable row level security;
create policy own_profile on profiles for all using (id = auth.uid()) with check (id = auth.uid());

alter table audit_log enable row level security;
create policy own_audit_read on audit_log for select using (user_id = auth.uid());   -- append-only: no client writes

alter table ai_model_routes enable row level security;
create policy routes_read on ai_model_routes for select using (auth.role() = 'authenticated');

-- Clients may not forge server-side facts
revoke update, delete on tamper_events from authenticated;
revoke insert, update, delete on score_snapshots from authenticated;
revoke insert, update, delete on ai_logs from authenticated;
-- Supabase grants EXECUTE to anon/authenticated explicitly, so revoke from them too
revoke execute on function fn_compute_snapshot(uuid, date) from public, anon, authenticated;
revoke execute on function fn_detect_tamper() from public, anon, authenticated;
