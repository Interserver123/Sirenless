-- Fix Supabase security advisor findings
-- 1) trigger functions must not be callable via /rest/v1/rpc (triggers still fire; EXECUTE is checked only at CREATE TRIGGER)
revoke execute on function fn_audit()               from public, anon, authenticated;
revoke execute on function fn_auto_clients()        from public, anon, authenticated;
revoke execute on function fn_auto_resource()       from public, anon, authenticated;
revoke execute on function fn_auto_syllabus()       from public, anon, authenticated;
revoke execute on function fn_block_rules_guard()   from public, anon, authenticated;
revoke execute on function fn_recalc_kr()           from public, anon, authenticated;
revoke execute on function fn_session_complete()    from public, anon, authenticated;
revoke execute on function fn_task_proof_of_work()  from public, anon, authenticated;
revoke execute on function fn_guard_kr_value()      from public, anon, authenticated;
revoke execute on function fn_init_kr()             from public, anon, authenticated;
revoke execute on function fn_session_insert()      from public, anon, authenticated;

-- 2) pin search_path on remaining functions
alter function fn_guard_kr_value()  set search_path = public;
alter function fn_init_kr()         set search_path = public;
alter function fn_session_insert()  set search_path = public;
alter function fn_expected_fraction(date, date, expected_curve, date) set search_path = public;
alter function fn_kr_progress(numeric, numeric, numeric)              set search_path = public;
alter function fn_pace(numeric, numeric)                              set search_path = public;
