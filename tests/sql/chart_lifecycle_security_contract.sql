\set ON_ERROR_STOP on
-- CHART-PR-043 stage 2A: the migration leaves every replaced function with the
-- hosted grants of 2026-11-30, and the new objects closed to app roles. Run
-- through scripts/test-chart-lifecycle-local.mjs.
begin;
set local statement_timeout = '20s';

do $assert$
declare
  v_expected record;
  v_actual text[];
  v_function pg_catalog.pg_proc;
begin
  for v_expected in
    select * from (values
      -- replaced, hosted grants unchanged
      ('public.clair_sign_encounter_chart(text,text,uuid,uuid,timestamptz,text)', array['authenticated', 'postgres']),
      ('public.clair_create_encounter_chart(text,text,uuid,uuid,timestamptz)', array['authenticated', 'postgres']),
      ('private.clair_ensure_encounter_first_chart_internal(text,text,uuid)', array['postgres']),
      ('public.clair_save_billing_payment_status_review_base(text,uuid,uuid,text,text,text)', array['postgres']),
      ('public.clair_cancel_reception_encounter(text,text,text,text)', array['authenticated', 'postgres']),
      ('private.clair_return_consultation_to_waiting_internal(text,text,uuid)', array['postgres']),
      ('private.clair_get_home_operations_source_snapshot_v2(text,date,boolean,boolean)', array['authenticated', 'postgres']),
      ('private.clair_staff_current_work_status_snapshot(text,text,date)', array['authenticated', 'postgres']),
      ('private.clair_staff_current_work_status_snapshot_v2(text,text,date)', array['postgres']),
      ('public.clair_advanced_chart_transfer(text,text,jsonb)', array['authenticated', 'postgres']),
      ('private.clair_list_reception_day_calendar_records_base(text,date)', array['postgres']),
      -- public.clair_update_reception_encounter is replaced without any grant
      -- statement, so its grants stay whatever they were in each database.
      -- new, internal
      ('private.clair_sync_consultation_chart_progress(text,uuid,uuid)', array['postgres']),
      ('private.clair_apply_chart_lifecycle_transition()', array['postgres'])
    ) expected(signature, grantees)
  loop
    select * into v_function from pg_catalog.pg_proc where oid = v_expected.signature::regprocedure;
    select array_agg(case when acl.grantee = 0 then 'PUBLIC' else pg_catalog.pg_get_userbyid(acl.grantee) end
        order by case when acl.grantee = 0 then 'PUBLIC' else pg_catalog.pg_get_userbyid(acl.grantee) end)
      into v_actual
    from pg_catalog.aclexplode(v_function.proacl) acl
    where acl.privilege_type = 'EXECUTE';
    if v_actual is distinct from v_expected.grantees then
      raise exception 'unexpected_grants on %: %', v_expected.signature, v_actual;
    end if;
    if not v_function.prosecdef or pg_catalog.pg_get_userbyid(v_function.proowner) <> 'postgres' then
      raise exception 'unexpected_owner_or_security on %', v_expected.signature;
    end if;
  end loop;

  -- Both migrations ran before this contract: the transition left no closed status.
  if exists (select 1 from public.encounters where status in ('ordered', 'ready_for_billing', 'completed')) then
    raise exception 'transition_migration_not_applied';
  end if;

  -- New functions pin an empty search_path.
  if exists (
    select 1 from pg_catalog.pg_proc p
    where p.oid in ('private.clair_sync_consultation_chart_progress(text,uuid,uuid)'::regprocedure,
        'private.clair_apply_chart_lifecycle_transition()'::regprocedure)
      and p.proconfig is distinct from array['search_path=""']
  ) then
    raise exception 'new_function_search_path_not_empty';
  end if;

  -- The encounter-level completion RPC is closed to app roles and still exists.
  if has_function_privilege('authenticated', 'public.clair_complete_chart(text,text,uuid)', 'execute')
    or has_function_privilege('anon', 'public.clair_complete_chart(text,text,uuid)', 'execute') then
    raise exception 'complete_chart_executable_by_app_role';
  end if;

  -- The transition log is internal.
  if not (select relrowsecurity from pg_catalog.pg_class where oid = 'private.chart_lifecycle_transition_log'::regclass) then
    raise exception 'transition_log_rls_disabled';
  end if;
  if exists (
    select 1
    from unnest(array['anon', 'authenticated', 'service_role']) role_name
    cross join unnest(array['select', 'insert', 'update', 'delete']) privilege
    where has_table_privilege(role_name, 'private.chart_lifecycle_transition_log', privilege)
  ) then
    raise exception 'transition_log_granted_to_app_role';
  end if;
end;
$assert$;

select 'PASS chart_lifecycle_security_contract' as result;
rollback;
