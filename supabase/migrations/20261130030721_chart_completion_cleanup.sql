-- CHART-PR-043 stage 4: remove the encounter-level completion functions.
--
-- Draft section 11.1 row 4. `진료 종료` is gone from the app (stage 1), and
-- stage 2A closed public.clair_complete_chart to app roles. A chart now
-- completes through public.clair_sign_encounter_chart, and the consultation
-- projection follows chart state. These three functions have no caller:
--   - public.clair_complete_chart: the retired `진료 종료` RPC.
--   - public.clair_complete_chart_encounter_base: its writer (encounter to
--     `ready_for_billing`, billing queue entry). Only clair_complete_chart calls it.
--   - public.clair_get_chart_completion: the reader of the retired
--     `GET /chart/completion` route. Only the two functions above call it.
--
-- What stays: the encounter status check keeps `ordered`, `ready_for_billing`
-- and `completed` (old rows, the transition log and the stage 2A restore script
-- use them), and the audit event type `chart.completed` (old audit rows).
--
-- The guard refuses the drop when another function body still names one of
-- the three functions.
-- Restore script: supabase/snippets/chart-pr-043_stage4_restore.sql.

do $guard$
declare
  v_callers text;
begin
  select string_agg(p.oid::regprocedure::text, ', ' order by p.oid::regprocedure::text)
    into v_callers
  from pg_catalog.pg_proc p
  join pg_catalog.pg_namespace n on n.oid = p.pronamespace
  where p.prosrc ~ '(clair_complete_chart|clair_get_chart_completion)'
    and not (n.nspname = 'public' and p.proname in (
      'clair_complete_chart', 'clair_complete_chart_encounter_base', 'clair_get_chart_completion'));
  if v_callers is not null then
    raise exception 'chart_completion_function_still_called: %', v_callers;
  end if;
end;
$guard$;

drop function public.clair_complete_chart(text, text, uuid);
drop function public.clair_complete_chart_encounter_base(text, text, uuid);
drop function public.clair_get_chart_completion(text, uuid);
