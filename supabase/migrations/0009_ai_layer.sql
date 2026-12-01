-- Phase 5: AI layer

-- 1) Real OpenRouter routes (checked against openrouter.ai/api/v1/models on 2026-12-01; $/1M in/out).
--    claude-haiku-5.5 0.10/0.50 · deepseek-v4.1-flash-1017 0.02/0.20 · claude-sonnet-5.5 2/10
delete from ai_model_routes;
insert into ai_model_routes (task_key, model_chain, max_tokens, temperature, notes) values
  ('coach_chat',           array['anthropic/claude-haiku-5.5', 'deepseek/deepseek-v4.1-flash-1017'], 700, 0.4, 'daily, strict coach'),
  ('quick_add_fallback',   array['deepseek/deepseek-v4.1-flash-1017', 'anthropic/claude-haiku-5.5'], 200, 0,   'only if the local parser is unsure'),
  ('media_check',          array['deepseek/deepseek-v4.1-flash-1017', 'anthropic/claude-haiku-5.5'], 120, 0,   'only if the rule check is ambiguous'),
  ('daily_summary',        array['deepseek/deepseek-v4.1-flash-1017', 'anthropic/claude-haiku-5.5'], 160, 0.3, '2-line nightly summary'),
  ('weekly_review',        array['anthropic/claude-sonnet-5.5', 'anthropic/claude-haiku-5.5'],        1200, 0.3, 'weekly, deep'),
  ('monthly_plan',         array['anthropic/claude-sonnet-5.5', 'anthropic/claude-haiku-5.5'],        2000, 0.3, 'monthly, deep'),
  ('onboarding_interview', array['anthropic/claude-sonnet-5.5', 'anthropic/claude-haiku-5.5'],        1500, 0.5, 'one-off, deep'),
  ('syllabus_extract',     array['anthropic/claude-haiku-5.5', 'google/gemini-3.8-flash'],           4000, 0,   'long context, one-off');

-- 2) Tutorial approvals happen on the server (ai-gateway, service role). A client insert is always
--    pending, so the app can't approve its own request.
create or replace function fn_media_request_guard() returns trigger
language plpgsql set search_path = public as $$
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    if tg_op = 'INSERT' then
      new.status := 'pending';
      new.decided_by := null;
    elsif new.status is distinct from old.status or new.decided_by is distinct from old.decided_by then
      raise exception 'Tutorial approval is decided by the server';
    end if;
  end if;
  return new;
end $$;
revoke execute on function fn_media_request_guard() from public, anon, authenticated;
create trigger trg_media_request_guard before insert or update on media_requests
  for each row execute function fn_media_request_guard();

-- 3) Month-to-date AI spend for the caller (budget display + gateway check).
create or replace function my_ai_spend(p_since timestamptz default date_trunc('month', now()))
returns numeric language sql stable security invoker set search_path = public as $$
  select coalesce(sum(cost_usd), 0) from ai_logs where user_id = auth.uid() and at >= p_since
$$;
grant execute on function my_ai_spend(timestamptz) to authenticated;
