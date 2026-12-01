-- Scheduled jobs (Supabase: enable pg_cron extension in dashboard first)
create extension if not exists pg_cron;

-- Tamper detection every minute
select cron.schedule('guardian-tamper', '* * * * *', $$ select public.fn_detect_tamper(); $$);

-- Nightly score snapshot for every user, 18:05 UTC = 00:05 Asia/Dhaka (scores the day that just ended)
select cron.schedule('guardian-snapshots', '5 18 * * *', $$
  select public.fn_compute_snapshot(p.id, (now() at time zone p.timezone)::date - 1)
    from public.profiles p;
$$);
