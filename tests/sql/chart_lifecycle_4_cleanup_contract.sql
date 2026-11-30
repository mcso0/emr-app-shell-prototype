\set ON_ERROR_STOP on
-- CHART-PR-043 stage 4: the encounter-level completion functions are gone,
-- nothing names them, the retired encounter status values stay valid, a chart
-- still completes, and supabase/snippets/chart-pr-043_stage4_restore.sql puts
-- the three functions back. Run through scripts/test-chart-lifecycle-local.mjs:
-- the runner replaces the `--! run-stage4-restore-script` line with the script.
-- Synthetic rows only.
begin;
set local statement_timeout = '30s';
set local lock_timeout = '3s';

do $assert$
declare
  v_signature text;
begin
  foreach v_signature in array array[
    'public.clair_complete_chart(text,text,uuid)',
    'public.clair_complete_chart_encounter_base(text,text,uuid)',
    'public.clair_get_chart_completion(text,uuid)'
  ] loop
    if to_regprocedure(v_signature) is not null then
      raise exception 'completion_function_still_exists: %', v_signature;
    end if;
  end loop;
  if exists (select 1 from pg_catalog.pg_proc p
             where p.prosrc ~ '(clair_complete_chart|clair_get_chart_completion)') then
    raise exception 'completion_function_still_named: %', (
      select string_agg(p.oid::regprocedure::text, ', ') from pg_catalog.pg_proc p
      where p.prosrc ~ '(clair_complete_chart|clair_get_chart_completion)');
  end if;
  -- Old audit rows keep their event type.
  if (select pg_get_constraintdef(oid) from pg_catalog.pg_constraint
      where conrelid = 'public.audit_events'::regclass and conname = 'audit_events_event_type_check')
    not like '%''chart.completed''%' then
    raise exception 'chart_completed_event_type_removed';
  end if;
end;
$assert$;

update public.workspace_permission_roles role
set permissions = '{"allowed":["chart:view","chart:update"]}'::jsonb
where role.workspace_id = 'workspace-clair-cheongdam' and role.role_key = 'general';

insert into public.patients(id, workspace_id, patient_no, name, species, sex)
values ('96430000-0000-4000-8000-00000000000e', 'workspace-clair-cheongdam',
  'LIFECYCLE-043-C', 'Synthetic lifecycle stage 4 patient', 'dog', 'unknown');

-- The retired status values stay valid: old rows and the stage 2A restore use them.
insert into public.encounters(id, workspace_id, patient_id, primary_veterinarian_id, encounter_no,
  reception_type, status, checked_in_at, started_at)
values
  ('96430000-0000-4000-8000-0000000001c2', 'workspace-clair-cheongdam', '96430000-0000-4000-8000-00000000000e',
    '49110000-0000-4000-8000-000000000003', 'LIFECYCLE-043-C2', 'walk_in', 'ordered', now(), now()),
  ('96430000-0000-4000-8000-0000000001c3', 'workspace-clair-cheongdam', '96430000-0000-4000-8000-00000000000e',
    '49110000-0000-4000-8000-000000000003', 'LIFECYCLE-043-C3', 'walk_in', 'ready_for_billing', now(), now()),
  ('96430000-0000-4000-8000-0000000001c4', 'workspace-clair-cheongdam', '96430000-0000-4000-8000-00000000000e',
    '49110000-0000-4000-8000-000000000003', 'LIFECYCLE-043-C4', 'walk_in', 'completed', now(), now());

-- A called visit with one chart in progress.
insert into public.encounters(id, workspace_id, patient_id, primary_veterinarian_id, encounter_no,
  reception_type, status, checked_in_at, started_at)
values ('96430000-0000-4000-8000-0000000001c1', 'workspace-clair-cheongdam',
  '96430000-0000-4000-8000-00000000000e', '49110000-0000-4000-8000-000000000003',
  'LIFECYCLE-043-C1', 'walk_in', 'in_consultation', now(), now());
insert into public.waiting_queue_entries(id, workspace_id, encounter_id, queue_type, status, entered_at, called_at)
values ('96430000-0000-4000-8000-0000000002c1', 'workspace-clair-cheongdam',
  '96430000-0000-4000-8000-0000000001c1', 'consultation', 'in_progress', now(), now());
insert into public.soap_notes(id, workspace_id, encounter_id, author_user_id, status)
values ('96430000-0000-4000-8000-0000000005c1', 'workspace-clair-cheongdam',
  '96430000-0000-4000-8000-0000000001c1', '49110000-0000-4000-8000-000000000003', 'draft');

-- The chart completes through the chart RPC alone.
set local role authenticated;
select set_config('request.jwt.claim.sub', '49110000-0000-4000-8000-000000000003', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
do $test$
declare
  w text := 'workspace-clair-cheongdam';
  actor text := '49110000-0000-4000-8000-000000000003';
  e uuid := '96430000-0000-4000-8000-0000000001c1';
  c uuid := '96430000-0000-4000-8000-0000000005c1';
  chart jsonb;
begin
  select value into chart from jsonb_array_elements(public.clair_list_encounter_charts(w, e)) value where value->>'id' = c::text;
  chart := public.clair_sign_encounter_chart(w, actor, e, c, (chart->>'updatedAt')::timestamptz);
  if chart->>'status' <> 'signed' then raise exception 'chart_not_completed: %', chart; end if;
end;
$test$;
reset role;

do $assert$
declare
  v_encounter public.encounters;
  v_entry public.waiting_queue_entries;
begin
  select * into v_encounter from public.encounters where id = '96430000-0000-4000-8000-0000000001c1';
  select * into v_entry from public.waiting_queue_entries where id = '96430000-0000-4000-8000-0000000002c1';
  if v_encounter.status <> 'in_consultation' or v_encounter.chart_completed_at is null
    or v_encounter.chart_completed_by_user_id::text <> '49110000-0000-4000-8000-000000000003' then
    raise exception 'encounter_projection_wrong: % %', v_encounter.status, v_encounter.chart_completed_at;
  end if;
  if v_entry.status <> 'done' then raise exception 'consultation_entry_not_done: %', v_entry.status; end if;
end;
$assert$;

--! run-stage4-restore-script

do $assert$
declare
  v_expected record;
begin
  for v_expected in
    select * from (values
      ('public.clair_get_chart_completion(text,uuid)', 'cb87affc597771c34c55cb32905dbaf0'),
      ('public.clair_complete_chart_encounter_base(text,text,uuid)', '841fc3bccec76d404e9ce0a74e9a2f52'),
      ('public.clair_complete_chart(text,text,uuid)', '93488da273f10c9ef01208185deb0ad0')
    ) expected(signature, stage2a_md5)
  loop
    if to_regprocedure(v_expected.signature) is null
      or md5(pg_get_functiondef(v_expected.signature::regprocedure)) <> v_expected.stage2a_md5 then
      raise exception 'function_not_restored: %', v_expected.signature;
    end if;
    if pg_get_userbyid((select proowner from pg_catalog.pg_proc where oid = v_expected.signature::regprocedure)) <> 'postgres' then
      raise exception 'restored_owner_wrong: %', v_expected.signature;
    end if;
  end loop;
  -- Grants as read on hosted on 2026-11-30: the reader for authenticated, the
  -- two writers for the owner only; no PUBLIC, anon or service_role.
  if not has_function_privilege('authenticated', 'public.clair_get_chart_completion(text,uuid)', 'execute') then
    raise exception 'completion_reader_grant_not_restored';
  end if;
  if has_function_privilege('anon', 'public.clair_get_chart_completion(text,uuid)', 'execute')
    or has_function_privilege('service_role', 'public.clair_get_chart_completion(text,uuid)', 'execute') then
    raise exception 'completion_reader_open_beyond_hosted';
  end if;
  if exists (
    select 1 from pg_catalog.pg_proc p, pg_catalog.aclexplode(coalesce(p.proacl, pg_catalog.acldefault('f', p.proowner))) a
    where p.oid in ('public.clair_get_chart_completion(text,uuid)'::regprocedure,
        'public.clair_complete_chart_encounter_base(text,text,uuid)'::regprocedure,
        'public.clair_complete_chart(text,text,uuid)'::regprocedure)
      and a.privilege_type = 'EXECUTE' and a.grantee = 0
  ) then
    raise exception 'restored_function_executable_by_public';
  end if;
  if has_function_privilege('authenticated', 'public.clair_complete_chart(text,text,uuid)', 'execute')
    or has_function_privilege('anon', 'public.clair_complete_chart(text,text,uuid)', 'execute')
    or has_function_privilege('service_role', 'public.clair_complete_chart(text,text,uuid)', 'execute')
    or has_function_privilege('authenticated', 'public.clair_complete_chart_encounter_base(text,text,uuid)', 'execute')
    or has_function_privilege('anon', 'public.clair_complete_chart_encounter_base(text,text,uuid)', 'execute')
    or has_function_privilege('service_role', 'public.clair_complete_chart_encounter_base(text,text,uuid)', 'execute') then
    raise exception 'restored_writer_open_to_app_role';
  end if;
  -- The restored reader sees the visit completed above.
  if public.clair_get_chart_completion('workspace-clair-cheongdam', '96430000-0000-4000-8000-0000000001c1')->>'chartCompletedAt' is null then
    raise exception 'restored_reader_wrong';
  end if;
end;
$assert$;

select 'PASS chart_lifecycle_4_cleanup_contract' as result;
rollback;
