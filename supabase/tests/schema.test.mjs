import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'node:fs';

const db = new PGlite();
// Apply every migration in order, except pg_cron ones (extension unavailable in PGlite)
const dir = new URL('../migrations/', import.meta.url);
const migration = process.argv[2]
  ? readFileSync(process.argv[2], 'utf8')
  : readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()
      .map((f) => readFileSync(new URL(f, dir), 'utf8'))
      .filter((sql) => !/create extension if not exists pg_cron/i.test(sql))
      .join('\n');
let pass = 0, fail = 0;
const ok = (name, cond) => { cond ? pass++ : fail++; console.log(`${cond ? 'PASS' : 'FAIL'} ${name}`); };
const expectErr = async (name, sql, re) => {
  try { await db.exec(sql); ok(name + ' (expected error, none)', false); }
  catch (e) { ok(name, re.test(e.message)); if (!re.test(e.message)) console.log('   got:', e.message); }
};
const one = async (sql) => (await db.query(sql)).rows[0];

// Supabase stubs
await db.exec(`
  create role authenticated; create role anon;
  create schema auth;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql as $$ select '11111111-1111-1111-1111-111111111111'::uuid $$;
  create function auth.role() returns text language sql as $$ select 'authenticated' $$;
  insert into auth.users values ('11111111-1111-1111-1111-111111111111');
`);
await db.exec(migration);
ok('migration applied', true);

const U = `'11111111-1111-1111-1111-111111111111'`;
await db.exec(`
  insert into profiles (id) values (${U});
  insert into life_areas (id, user_id, name, weight) values
    ('aaaaaaaa-0000-0000-0000-000000000001', ${U}, 'Academic', 0.5),
    ('aaaaaaaa-0000-0000-0000-000000000002', ${U}, 'Professional', 0.5);
  insert into goals (id, user_id, area_id, level, title, start_date, end_date) values
    ('bbbbbbbb-0000-0000-0000-000000000001', ${U}, 'aaaaaaaa-0000-0000-0000-000000000001', 'month', 'Physics ch 1-10',
     current_date - 15, current_date + 15),
    ('bbbbbbbb-0000-0000-0000-000000000002', ${U}, 'aaaaaaaa-0000-0000-0000-000000000002', 'half', 'New clients',
     current_date - 30, current_date + 150);
  insert into key_results (id, user_id, goal_id, title, start_value, target_value) values
    ('cccccccc-0000-0000-0000-000000000001', ${U}, 'bbbbbbbb-0000-0000-0000-000000000001', 'Chapters', 0, 10);
  insert into key_results (id, user_id, goal_id, title, start_value, target_value, auto_source) values
    ('cccccccc-0000-0000-0000-000000000002', ${U}, 'bbbbbbbb-0000-0000-0000-000000000002', 'Clients won', 0, 3, 'clients_won');
`);

// KR derived value
await db.exec(`insert into progress_events (user_id, kr_id, delta, source) values (${U}, 'cccccccc-0000-0000-0000-000000000001', 3, 'manual')`);
ok('KR current_value recalculated', Number((await one(`select current_value from key_results where id='cccccccc-0000-0000-0000-000000000001'`)).current_value) === 3);
await expectErr('direct current_value write blocked',
  `update key_results set current_value = 9 where id='cccccccc-0000-0000-0000-000000000001'`, /derived/);

// Auto KR from client
await db.exec(`insert into clients (user_id, name, status, won_at) values (${U}, 'ABC Dental', 'active', current_date)`);
ok('client won → KR +1', Number((await one(`select current_value from key_results where id='cccccccc-0000-0000-0000-000000000002'`)).current_value) === 1);

// Proof of work
await db.exec(`insert into tasks (id, user_id, area_id, goal_id, kr_id, title, estimate_minutes, scheduled_date)
  values ('dddddddd-0000-0000-0000-000000000001', ${U}, 'aaaaaaaa-0000-0000-0000-000000000001',
          'bbbbbbbb-0000-0000-0000-000000000001', 'cccccccc-0000-0000-0000-000000000001', 'Physics ch4', 60, current_date)`);
await expectErr('task done without session rejected',
  `update tasks set status='done' where id='dddddddd-0000-0000-0000-000000000001'`, /requires 48 focus minutes/);

// Session: insert forces now/active; backdate blocked on update
await db.exec(`insert into focus_sessions (id, user_id, task_id, planned_minutes, started_at, status, actual_minutes)
  values ('eeeeeeee-0000-0000-0000-000000000001', ${U}, 'dddddddd-0000-0000-0000-000000000001', 60, now() - interval '5 hours', 'completed', 999)`);
const s0 = await one(`select status, actual_minutes, started_at > now() - interval '1 minute' as fresh from focus_sessions where id='eeeeeeee-0000-0000-0000-000000000001'`);
ok('session insert can\'t backdate / pre-complete', s0.status === 'active' && s0.actual_minutes === 0 && s0.fresh);
await db.exec(`update focus_sessions set started_at = now() - interval '5 hours' where id='eeeeeeee-0000-0000-0000-000000000001'`);
ok('session update can\'t backdate', (await one(`select started_at > now() - interval '1 minute' as f from focus_sessions where id='eeeeeeee-0000-0000-0000-000000000001'`)).f);

// Block rules frozen during session
await expectErr('block rule insert frozen in session',
  `insert into block_rules (user_id, kind, value) values (${U}, 'app', 'com.facebook.katana')`, /frozen/);

// Emergency exit needs 3 min wait
await db.exec(`update focus_sessions set exit_requested_at = now() where id='eeeeeeee-0000-0000-0000-000000000001'`);
await expectErr('instant emergency exit rejected',
  `update focus_sessions set status='broken', exit_reason='urge to scroll reels' where id='eeeeeeee-0000-0000-0000-000000000001'`, /3-minute/);
// 0005: client can't back-date the exit request
await db.exec(`update focus_sessions set exit_requested_at = null where id='eeeeeeee-0000-0000-0000-000000000001';
  update focus_sessions set exit_requested_at = now() - interval '1 hour' where id='eeeeeeee-0000-0000-0000-000000000001'`);
ok('exit request stamped with server time',
  (await one(`select exit_requested_at > now() - interval '1 minute' as f from focus_sessions where id='eeeeeeee-0000-0000-0000-000000000001'`)).f);
await expectErr('back-dated exit still rejected',
  `update focus_sessions set status='broken', exit_reason='urge to scroll reels' where id='eeeeeeee-0000-0000-0000-000000000001'`, /3-minute/);

// Simulate 60 real minutes (test-only: bypass trigger as superuser)
await db.exec(`alter table focus_sessions disable trigger trg_session_complete;
  update focus_sessions set started_at = now() - interval '61 minutes', exit_requested_at = null where id='eeeeeeee-0000-0000-0000-000000000001';
  alter table focus_sessions enable trigger trg_session_complete;
  update focus_sessions set status='completed', units_done=1 where id='eeeeeeee-0000-0000-0000-000000000001';`);
const s1 = await one(`select actual_minutes from focus_sessions where id='eeeeeeee-0000-0000-0000-000000000001'`);
ok('completed session minutes from server clock', s1.actual_minutes === 61);
ok('session units → KR progress', Number((await one(`select current_value from key_results where id='cccccccc-0000-0000-0000-000000000001'`)).current_value) === 4);
await db.exec(`update tasks set status='done' where id='dddddddd-0000-0000-0000-000000000001'`);
ok('task done after enough focus', (await one(`select status from tasks where id='dddddddd-0000-0000-0000-000000000001'`)).status === 'done');
await expectErr('ended session status final',
  `update focus_sessions set status='active' where id='eeeeeeee-0000-0000-0000-000000000001'`, /final/);

// Block rules pre-commitment
await db.exec(`insert into block_rules (id, user_id, kind, value) values ('ffffffff-0000-0000-0000-000000000001', ${U}, 'app', 'com.facebook.katana')`);
await expectErr('block rule delete rejected', `delete from block_rules where id='ffffffff-0000-0000-0000-000000000001'`, /cannot be deleted/);
await expectErr('block rule immediate retire rejected',
  `update block_rules set active_until = now() where id='ffffffff-0000-0000-0000-000000000001'`, /24h/);
await expectErr('block rule value edit rejected',
  `update block_rules set value='x' where id='ffffffff-0000-0000-0000-000000000001'`, /immutable/);
await db.exec(`update block_rules set active_until = now() + interval '25 hours' where id='ffffffff-0000-0000-0000-000000000001'`);
ok('block rule retire after 24h allowed', true);

// Tamper detection
await db.exec(`insert into devices (id, user_id, platform, name) values ('99999999-0000-0000-0000-000000000001', ${U}, 'android', 'phone');
  insert into focus_sessions (id, user_id, planned_minutes) values ('eeeeeeee-0000-0000-0000-000000000002', ${U}, 40);
  insert into session_devices (session_id, device_id, user_id, last_heartbeat_at)
    values ('eeeeeeee-0000-0000-0000-000000000002', '99999999-0000-0000-0000-000000000001', ${U}, now() - interval '4 minutes');`);
const n = await one(`select fn_detect_tamper() as n`);
ok('heartbeat loss → tampered', n.n === 1 && (await one(`select status from focus_sessions where id='eeeeeeee-0000-0000-0000-000000000002'`)).status === 'tampered');

// Scoring
ok('expected fraction linear', Number((await one(`select fn_expected_fraction(current_date-15, current_date+15, 'linear', current_date) as e`)).e) === 0.5);
ok('pace null in grace period', (await one(`select fn_pace(0.5, 0.05) as p`)).p === null);
await db.exec(`select fn_compute_snapshot(${U}, current_date)`);
const snaps = (await db.query(`select area_id, round(pace,2) pace, round(execution,2) exec, penalty, score from score_snapshots order by area_id nulls last`)).rows;
console.log(snaps);
const academic = snaps.find(r => r.area_id === 'aaaaaaaa-0000-0000-0000-000000000001');
// progress 0.4 / expected 0.5 = 0.8 pace; exec 1.0 → (0.55*0.8/1.2 + 0.25*1)/(0.8)=0.7708 → 77.1
ok('academic pace 0.80', Number(academic.pace) === 0.8);
ok('academic score 77.1', Number(academic.score) === 77.1);
const overall = snaps.find(r => r.area_id === null);
ok('overall has tamper penalty 5', Number(overall.penalty) === 5);

// new user bootstrap (0004)
await db.exec(`insert into auth.users values ('22222222-2222-2222-2222-222222222222')`);
ok('new user gets profile + 5 default areas',
  Number((await one(`select count(*) c from life_areas where user_id='22222222-2222-2222-2222-222222222222'`)).c) === 5 &&
  Number((await one(`select count(*) c from profiles where id='22222222-2222-2222-2222-222222222222'`)).c) === 1);
await db.exec(`select compute_my_score(current_date)`);
ok('compute_my_score works for caller', Number((await one(`select count(*) c from score_snapshots where user_id=${U} and snap_date=current_date`)).c) >= 1);

// planner (0006)
await db.exec(`insert into tasks (id, user_id, area_id, title, kind, estimate_minutes)
  values ('dddddddd-0000-0000-0000-000000000009', ${U}, 'aaaaaaaa-0000-0000-0000-000000000001', 'plan me', 'one_off', 30)`);
const applied = await one(`select apply_day_plans('[{"date":"2030-01-02","items":[{"task_id":"dddddddd-0000-0000-0000-000000000009","start":"09:00","minutes":30,"reason":"one_off"}],"overflow":[],"health":{}}]'::jsonb) as n`);
const pt = await one(`select scheduled_date::text d, scheduled_start::text s, status from tasks where id='dddddddd-0000-0000-0000-000000000009'`);
ok('apply_day_plans schedules the task', applied.n === 1 && pt.d === '2030-01-02' && pt.s === '09:00:00' && pt.status === 'scheduled');
ok('apply_day_plans audited as scheduler',
  Number((await one(`select count(*) c from audit_log where row_id='dddddddd-0000-0000-0000-000000000009' and actor='scheduler'`)).c) >= 1);
await db.exec(`update tasks set pinned = true, scheduled_start = '15:00' where id='dddddddd-0000-0000-0000-000000000009'`);
await db.exec(`select apply_day_plans('[{"date":"2030-01-03","items":[{"task_id":"dddddddd-0000-0000-0000-000000000009","start":"08:00","minutes":30}]}]'::jsonb)`);
ok('pinned task not moved by scheduler', (await one(`select scheduled_start::text s from tasks where id='dddddddd-0000-0000-0000-000000000009'`)).s === '15:00:00');
await db.exec(`update day_plans set status='locked' where plan_date='2030-01-02'`);
await expectErr('locked plan cannot unlock', `update day_plans set status='draft' where plan_date='2030-01-02'`, /cannot be unlocked/);
await db.exec(`select apply_day_plans('[{"date":"2030-01-02","items":[]}]'::jsonb)`);
ok('apply skips locked day', (await one(`select jsonb_array_length(items) n from day_plans where plan_date='2030-01-02'`)).n === 1);
await db.exec(`insert into tasks (id, user_id, area_id, title, kind, quota_minutes_week)
  values ('dddddddd-0000-0000-0000-00000000000a', ${U}, 'aaaaaaaa-0000-0000-0000-000000000001', 'robotics', 'quota', 240);
  insert into quota_ledger (user_id, task_id, week_start, quota_minutes, done_minutes) values (${U}, 'dddddddd-0000-0000-0000-00000000000a', '2030-01-06', 240, 100);
  insert into quota_ledger (user_id, task_id, week_start, quota_minutes, done_minutes) values (${U}, 'dddddddd-0000-0000-0000-00000000000a', '2030-01-13', 240, 0);`);
ok('quota shortfall carries into next week',
  Number((await one(`select carried_in_minutes c from quota_ledger where task_id='dddddddd-0000-0000-0000-00000000000a' and week_start='2030-01-13'`)).c) === 140);

// guardian device channel (0007)
const reg = (await one(`select register_device('windows', 'laptop') as r`)).r;
ok('register_device returns id + secret', reg.device_id && typeof reg.secret === 'string' && reg.secret.length >= 32);
ok('only a hash is stored', (await one(`select secret_hash <> '${reg.secret}' and length(secret_hash) = 64 as ok from devices where id='${reg.device_id}'`)).ok);
await expectErr('poll with wrong secret rejected', `select guardian_poll('${reg.device_id}', 'nope')`, /invalid device/);
await db.exec(`insert into focus_sessions (id, user_id, planned_minutes) values ('eeeeeeee-0000-0000-0000-000000000003', ${U}, 30)`);
const poll = (await one(`select guardian_poll('${reg.device_id}', '${reg.secret}') as p`)).p;
ok('poll returns active session + rules', poll.session?.id === 'eeeeeeee-0000-0000-0000-000000000003' && Array.isArray(poll.rules) && poll.rules.length >= 1);
ok('poll records heartbeat', Number((await one(`select count(*) c from session_devices where device_id='${reg.device_id}'`)).c) === 1);
await db.exec(`select guardian_report('${reg.device_id}', '${reg.secret}', 'urge', 'youtube.com')`);
ok('urge reported', Number((await one(`select count(*) c from urge_events where device_id='${reg.device_id}'`)).c) === 1);
await expectErr('bad report type rejected', `select guardian_report('${reg.device_id}', '${reg.secret}', 'hack', 'x')`, /unknown report/);

// AI layer (0009)
ok('transcribe route uses an audio-capable model', (await one(`select model_chain[1] m from ai_model_routes where task_key='transcribe'`)).m.startsWith('google/gemini'));
ok('real model routes seeded (incl. goal_draft)', Number((await one(`select count(*) c from ai_model_routes where model_chain[1] like 'anthropic/%' or model_chain[1] like 'deepseek/%'`)).c) === 9);
await db.exec(`insert into media_requests (id, user_id, url, video_id, reason, status, decided_by)
  values ('aaaaaaaa-1111-0000-0000-000000000001', ${U}, 'https://youtu.be/dQw4w9WgXcQ', 'dQw4w9WgXcQ', 'explains the derivation I am stuck on', 'approved', 'user')`);
ok('client cannot self-approve a tutorial', (await one(`select status from media_requests where id='aaaaaaaa-1111-0000-0000-000000000001'`)).status === 'pending');
await expectErr('client cannot flip approval later',
  `update media_requests set status='approved' where id='aaaaaaaa-1111-0000-0000-000000000001'`, /decided by the server/);
await db.exec(`insert into ai_logs (user_id, task_key, model, cost_usd, ok) values (${U}, 'coach_chat', 'x', 0.0123, true)`);
ok('my_ai_spend sums the caller', Number((await one(`select my_ai_spend() s`)).s) === 0.0123);

// hardening (0011)
ok('every own_rows policy uses (select auth.uid())', Number((await one(`select count(*) c from pg_policies where schemaname='public' and policyname='own_rows' and qual not like '%SELECT auth.uid()%'`)).c) === 0);
ok('single-column FKs are indexed', Number((await one(`select count(*) c from pg_constraint c where c.contype='f' and c.connamespace='public'::regnamespace and array_length(c.conkey,1)=1 and not exists (select 1 from pg_index i where i.indrelid=c.conrelid and i.indkey[0]=c.conkey[1])`)).c) === 0);
await db.exec(`insert into client_errors (message, route) values ('boom', '/today')`);
ok('client error logged for caller', (await one(`select user_id::text u from client_errors limit 1`)).u === '11111111-1111-1111-1111-111111111111');

// audit
ok('audit log populated', Number((await one(`select count(*) c from audit_log`)).c) > 0);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
