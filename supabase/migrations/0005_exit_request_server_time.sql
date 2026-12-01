-- Fix: exit_requested_at was client-supplied, so a client could back-date it and skip the 3-minute wait.
-- Now any change to exit_requested_at is stamped with server time (or cleared).
create or replace function fn_session_complete() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_kr key_results%rowtype; v_task tasks%rowtype; v_week date;
begin
  new.started_at := old.started_at;                 -- no back-dating
  if old.status <> 'active' then new.task_id := old.task_id; end if;  -- can't move minutes to another task later
  if new.exit_requested_at is distinct from old.exit_requested_at then
    new.exit_requested_at := case when new.exit_requested_at is null then null else now() end;
  end if;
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
    if old.exit_requested_at is null or now() - old.exit_requested_at < interval '3 minutes' then
      raise exception 'Emergency exit requires a 3-minute wait after request';
    end if;
    if coalesce(char_length(new.exit_reason), 0) < 10 then
      raise exception 'Emergency exit requires a reason (min 10 chars)';
    end if;
    new.ended_at := now();
  elsif old.status <> 'active' and new.status <> old.status then
    raise exception 'Session status is final once ended';
  end if;
  return new;
end $$;
revoke execute on function fn_session_complete() from public, anon, authenticated;
