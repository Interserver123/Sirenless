-- Voice typing on desktop: short Bangla/English recordings transcribed by a cheap audio-capable model.
-- (Android uses the phone's own speech recognizer and never calls this.)
insert into ai_model_routes (task_key, model_chain, max_tokens, temperature, notes) values
  ('transcribe', array['google/gemini-3-flash-preview', 'google/gemini-2.5-flash'], 1500, 0, 'voice typing: audio to text, Bangla + English, verbatim')
on conflict (task_key) do update set model_chain = excluded.model_chain, max_tokens = excluded.max_tokens, notes = excluded.notes;
