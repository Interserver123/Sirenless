-- Phase 6: AI goal drafting (onboarding / quarterly planning). Proposals only; the user approves in the app.
insert into ai_model_routes (task_key, model_chain, max_tokens, temperature, notes) values
  ('goal_draft', array['anthropic/claude-sonnet-5.5', 'anthropic/claude-haiku-5.5'], 2500, 0.3, 'turns a free-text life description into goals + key results')
on conflict (task_key) do update set model_chain = excluded.model_chain, max_tokens = excluded.max_tokens, notes = excluded.notes;
