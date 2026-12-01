-- Phase 4: Guardian device channel.
-- The Windows service (and later Android) authenticates with a per-device secret, not the user's
-- login session (sharing a refresh token between app and service would break token rotation).
-- Only a SHA-256 hash of the secret is stored. RPCs are SECURITY DEFINER and check the hash.

alter table devices add column secret_hash text;
alter table devices add column revoked boolean not null default false;

create or replace function fn_hash_secret(p text) returns text
language sql immutable set search_path = public as $$
  select encode(sha256(convert_to(p, 'UTF8')), 'hex')
$$;
revoke execute on function fn_hash_secret(text) from public, anon, authenticated;

-- Signed-in user registers this machine. Returns the secret ONCE.
create or replace function register_device(p_platform device_platform, p_name text)
returns json language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_secret text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  insert into devices (user_id, platform, name, guardian, secret_hash, last_seen_at)
  values (auth.uid(), p_platform, left(p_name, 80), 'service', fn_hash_secret(v_secret), null)
  returning id into v_id;
  return json_build_object('device_id', v_id, 'secret', v_secret);
end $$;
revoke execute on function register_device(device_platform, text) from public, anon;
grant execute on function register_device(device_platform, text) to authenticated;

-- Device poll: heartbeat + current enforcement state. Callable with the anon key + device secret.
create or replace function guardian_poll(p_device_id uuid, p_secret text)
returns json language plpgsql security definer set search_path = public as $$
declare d devices%rowtype; s focus_sessions%rowtype; v_rules json; v_media json;
begin
  select * into d from devices where id = p_device_id;
  if not found or d.revoked or d.secret_hash is distinct from fn_hash_secret(p_secret) then
    raise exception 'invalid device credentials';
  end if;
  update devices set last_seen_at = now() where id = d.id;

  select * into s from focus_sessions where user_id = d.user_id and status = 'active';
  if found then
    insert into session_devices (session_id, device_id, user_id, last_heartbeat_at)
    values (s.id, d.id, d.user_id, now())
    on conflict (session_id, device_id) do update set last_heartbeat_at = now(), enforcement_ok = true;
  end if;

  select coalesce(json_agg(json_build_object('kind', r.kind, 'value', r.value, 'scope', r.scope, 'schedule', r.schedule)), '[]'::json)
    into v_rules
    from block_rules r
   where r.user_id = d.user_id
     and r.active_from <= now()
     and (r.active_until is null or r.active_until > now())
     and (r.platform is null or r.platform = d.platform);

  select coalesce(json_agg(m.video_id), '[]'::json) into v_media
    from media_requests m
   where m.user_id = d.user_id and m.status = 'approved' and s.id is not null and m.session_id = s.id and m.video_id is not null;

  return json_build_object(
    'server_time', now(),
    'session', case when s.id is null then null else json_build_object(
      'id', s.id, 'started_at', s.started_at, 'planned_minutes', s.planned_minutes) end,
    'rules', v_rules,
    'approved_videos', v_media
  );
end $$;
revoke execute on function guardian_poll(uuid, text) from public;
grant execute on function guardian_poll(uuid, text) to anon, authenticated;

-- Device reports: urges (blocked app/site attempts) and tamper signals.
create or replace function guardian_report(p_device_id uuid, p_secret text, p_type text, p_target text, p_detail text default '')
returns void language plpgsql security definer set search_path = public as $$
declare d devices%rowtype; v_session uuid;
begin
  select * into d from devices where id = p_device_id;
  if not found or d.revoked or d.secret_hash is distinct from fn_hash_secret(p_secret) then
    raise exception 'invalid device credentials';
  end if;
  select id into v_session from focus_sessions where user_id = d.user_id and status = 'active';
  if p_type = 'urge' then
    insert into urge_events (user_id, device_id, session_id, target)
    values (d.user_id, d.id, v_session, left(p_target, 200));
  elsif p_type in ('accessibility_disabled','app_killed','service_stopped','admin_login','clock_change','other') then
    insert into tamper_events (user_id, session_id, device_id, kind, detail)
    values (d.user_id, v_session, d.id, p_type::tamper_kind, left(coalesce(p_detail, ''), 500));
  else
    raise exception 'unknown report type';
  end if;
end $$;
revoke execute on function guardian_report(uuid, text, text, text, text) from public;
grant execute on function guardian_report(uuid, text, text, text, text) to anon, authenticated;

-- Users must not read secret hashes through the API (table-level grants override column revokes,
-- so revoke the table grant and re-grant safe columns).
revoke select on devices from anon, authenticated;
grant select (id, user_id, platform, name, push_token, guardian, last_seen_at, created_at, revoked) on devices to authenticated;
