-- Fix: two concurrent compute_my_score calls (e.g. React StrictMode double effect, two devices) raced on
-- delete+insert into score_snapshots and one failed with a unique violation (HTTP 409).
-- Serialize per user with a transaction-scoped advisory lock.
create or replace function compute_my_score(p_date date default current_date) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  perform pg_advisory_xact_lock(hashtext('snapshot:' || auth.uid()::text));
  perform fn_compute_snapshot(auth.uid(), p_date);
end $$;
revoke execute on function compute_my_score(date) from public, anon;
grant execute on function compute_my_score(date) to authenticated;
