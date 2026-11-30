\set ON_ERROR_STOP on
-- CHART-PR-043 stage 2B: the migration leaves every replaced function with its
-- hosted grants, opens only the two new RPCs to `authenticated`, and keeps the
-- helpers internal. Run through scripts/test-chart-lifecycle-local.mjs.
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
      ('public.clair_save_chart_soap_note_v4_capability_base(text,text,uuid,uuid,jsonb,timestamptz,text,text,text)', array['postgres'], false),
      ('public.clair_save_chart_diagnoses_v2(text,text,uuid,uuid,jsonb,text,uuid[])', array['authenticated', 'postgres'], false),
      ('public.clair_confirm_chart_order_candidates_for_chart(text,uuid,uuid,uuid,uuid[],text,text)', array['authenticated', 'postgres'], false),
      ('public.clair_confirm_chart_order_candidates_with_actual_for_chart(text,uuid,uuid,uuid,uuid[],text,text,jsonb)', array['authenticated', 'postgres'], false),
      ('public.clair_mutate_chart_order_execution_for_chart(text,uuid,uuid,uuid,text,text,integer,jsonb,text)', array['authenticated', 'postgres'], false),
      ('private.clair_get_chart_order_billing_summary_internal(text,uuid)', array['postgres'], false),
      -- new
      ('public.clair_reopen_encounter_chart(text,text,uuid,uuid,text,timestamptz,text)', array['authenticated', 'postgres'], true),
      ('public.clair_list_chart_revisions(text,uuid,uuid)', array['authenticated', 'postgres'], true),
      ('private.clair_chart_revision_snapshot(text,uuid)', array['postgres'], true),
      ('private.clair_keep_chart_late_edit_revision(text,uuid,uuid,jsonb)', array['postgres'], true),
      ('private.clair_require_order_chart_in_progress(text,uuid)', array['postgres'], true)
    ) expected(signature, grantees, is_new)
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
    if v_expected.is_new and v_function.proconfig is distinct from array['search_path=""'] then
      raise exception 'new_function_search_path_not_empty on %', v_expected.signature;
    end if;
  end loop;

  -- The legacy order action base confirms and bills with no chart check. It is
  -- closed to app roles, it still exists, and nothing calls it.
  if has_function_privilege('authenticated', 'public.clair_save_chart_order_action_a3_base(text,uuid,uuid,text,uuid[])', 'execute')
    or has_function_privilege('anon', 'public.clair_save_chart_order_action_a3_base(text,uuid,uuid,text,uuid[])', 'execute') then
    raise exception 'order_action_base_executable_by_app_role';
  end if;
  if exists (select 1 from pg_catalog.pg_proc p where p.prosrc ilike '%clair\_save\_chart\_order\_action\_a3\_base%') then
    raise exception 'order_action_base_has_a_caller';
  end if;

  -- The completed-chart refusal is used by the three vet-side order writers
  -- only. No fulfillment-side function refers to it.
  if (select array_agg(p.proname::text order by p.proname) from pg_catalog.pg_proc p
    where p.prosrc ilike '%clair\_require\_order\_chart\_in\_progress%')
    is distinct from array['clair_confirm_chart_order_candidates_for_chart',
      'clair_confirm_chart_order_candidates_with_actual_for_chart', 'clair_mutate_chart_order_execution_for_chart'] then
    raise exception 'order_chart_lock_used_elsewhere: %', (select array_agg(p.proname::text order by p.proname)
      from pg_catalog.pg_proc p where p.prosrc ilike '%clair\_require\_order\_chart\_in\_progress%');
  end if;

  -- The revision kind column.
  if not exists (
    select 1 from pg_catalog.pg_attribute a
    join pg_catalog.pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum
    where a.attrelid = 'public.soap_note_revisions'::regclass and a.attname = 'kind' and a.attnotnull
      and pg_catalog.format_type(a.atttypid, a.atttypmod) = 'text'
      and pg_catalog.pg_get_expr(d.adbin, d.adrelid) = '''amendment''::text'
  ) then
    raise exception 'revision_kind_column_wrong';
  end if;
  if not exists (select 1 from pg_catalog.pg_constraint
    where conrelid = 'public.soap_note_revisions'::regclass and conname = 'soap_note_revisions_kind_check' and contype = 'c') then
    raise exception 'revision_kind_check_missing';
  end if;

  -- Revisions stay reachable only through RPCs: no row privilege for app roles.
  if exists (
    select 1
    from unnest(array['anon', 'authenticated']) role_name
    cross join unnest(array['select', 'insert', 'update', 'delete']) privilege
    where has_table_privilege(role_name, 'public.soap_note_revisions', privilege)
  ) then
    raise exception 'revisions_table_granted_to_app_role';
  end if;
  if not (select relrowsecurity from pg_catalog.pg_class where oid = 'public.soap_note_revisions'::regclass) then
    raise exception 'revisions_table_rls_disabled';
  end if;
end;
$assert$;

-- An app role cannot call the helpers.
set local role authenticated;
select set_config('request.jwt.claim.sub', '49110000-0000-4000-8000-000000000003', true);
do $test$
declare
  denied boolean;
begin
  denied := false;
  begin perform private.clair_chart_revision_snapshot('workspace-clair-cheongdam', gen_random_uuid());
  exception when insufficient_privilege then denied := true; end;
  if not denied then raise exception 'snapshot_helper_callable'; end if;
  denied := false;
  begin perform private.clair_keep_chart_late_edit_revision('workspace-clair-cheongdam', gen_random_uuid(), gen_random_uuid());
  exception when insufficient_privilege then denied := true; end;
  if not denied then raise exception 'late_edit_helper_callable'; end if;
  denied := false;
  begin perform public.clair_save_chart_order_action_a3_base('workspace-clair-cheongdam',
    '49110000-0000-4000-8000-000000000003', gen_random_uuid(), 'confirm', array[gen_random_uuid()]);
  exception when insufficient_privilege then denied := true; end;
  if not denied then raise exception 'order_action_base_callable'; end if;
  denied := false;
  begin perform private.clair_require_order_chart_in_progress('workspace-clair-cheongdam', gen_random_uuid());
  exception when insufficient_privilege then denied := true; end;
  if not denied then raise exception 'order_chart_helper_callable'; end if;
end;
$test$;
reset role;

select 'PASS chart_lifecycle_2b_security_contract' as result;
rollback;
