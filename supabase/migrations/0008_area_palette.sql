-- Design system: life-area colors from docs/03-design-principles.md
create or replace function fn_bootstrap_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id) values (new.id) on conflict do nothing;
  insert into life_areas (user_id, name, weight, color, sort) values
    (new.id, 'Professional', 0.30, '#f0a93b', 1),
    (new.id, 'Academic',     0.25, '#3bb8a9', 2),
    (new.id, 'Skills',       0.25, '#9a8cf2', 3),
    (new.id, 'Reading',      0.10, '#cdb78e', 4),
    (new.id, 'Health',       0.10, '#69c38a', 5)
  on conflict (user_id, name) do nothing;
  return new;
end $$;
revoke execute on function fn_bootstrap_user() from public, anon, authenticated;

-- recolor existing default areas that still carry the old defaults
update life_areas set color = case name
    when 'Professional' then '#f0a93b' when 'Academic' then '#3bb8a9' when 'Skills' then '#9a8cf2'
    when 'Reading' then '#cdb78e' when 'Health' then '#69c38a' else color end
 where color in ('#3b82f6', '#22c55e', '#a855f7', '#eab308', '#ef4444');
