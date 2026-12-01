-- Phase 1: new-user bootstrap + user-callable score recompute

-- 1) Every new auth user gets a profile + default life areas (editable later).
create or replace function fn_bootstrap_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id) values (new.id) on conflict do nothing;
  insert into life_areas (user_id, name, weight, color, sort) values
    (new.id, 'Professional', 0.30, '#3b82f6', 1),
    (new.id, 'Academic',     0.25, '#22c55e', 2),
    (new.id, 'Skills',       0.25, '#a855f7', 3),
    (new.id, 'Reading',      0.10, '#eab308', 4),
    (new.id, 'Health',       0.10, '#ef4444', 5)
  on conflict (user_id, name) do nothing;
  return new;
end $$;
revoke execute on function fn_bootstrap_user() from public, anon, authenticated;

create trigger trg_bootstrap_user after insert on auth.users
  for each row execute function fn_bootstrap_user();

-- 2) Recompute the CALLER's own snapshot (can't target another user).
create or replace function compute_my_score(p_date date default current_date) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  perform fn_compute_snapshot(auth.uid(), p_date);
end $$;
revoke execute on function compute_my_score(date) from public, anon;
grant execute on function compute_my_score(date) to authenticated;
