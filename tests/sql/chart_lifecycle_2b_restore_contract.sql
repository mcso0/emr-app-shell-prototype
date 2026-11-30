\set ON_ERROR_STOP on
-- CHART-PR-043 stage 2B: supabase/snippets/chart-pr-043_stage2b_restore.sql puts
-- the six replaced functions back, closes the two new RPCs, and keeps the rows
-- written under stage 2B. Run through scripts/test-chart-lifecycle-local.mjs: the
-- runner replaces the `--! run-stage2b-restore-script` line with the script.
-- Synthetic rows only.
begin;
set local statement_timeout = '30s';
set local lock_timeout = '3s';

update public.workspace_permission_roles role
set permissions = '{"allowed":["chart:view","chart:update"]}'::jsonb
where role.workspace_id = 'workspace-clair-cheongdam' and role.role_key = 'general';

insert into public.patients(id, workspace_id, patient_no, name, species, sex)
values ('96430000-0000-4000-8000-00000000000d', 'workspace-clair-cheongdam',
  'LIFECYCLE-043-S', 'Synthetic lifecycle stage 2B restore patient', 'dog', 'unknown');
insert into public.encounters(id, workspace_id, patient_id, primary_veterinarian_id, encounter_no,
  reception_type, status, checked_in_at, started_at, chart_completed_at)
values ('96430000-0000-4000-8000-0000000001b1', 'workspace-clair-cheongdam',
  '96430000-0000-4000-8000-00000000000d', '49110000-0000-4000-8000-000000000003',
  'LIFECYCLE-043-S1', 'walk_in', 'in_consultation', now(), now(), now());
insert into public.waiting_queue_entries(id, workspace_id, encounter_id, queue_type, status, entered_at, called_at, finished_at)
values ('96430000-0000-4000-8000-0000000002f1', 'workspace-clair-cheongdam',
  '96430000-0000-4000-8000-0000000001b1', 'consultation', 'done', now(), now(), now());
insert into public.soap_notes(id, workspace_id, encounter_id, author_user_id, status, signed_at)
values ('96430000-0000-4000-8000-0000000005b1', 'workspace-clair-cheongdam',
  '96430000-0000-4000-8000-0000000001b1', '49110000-0000-4000-8000-000000000003', 'signed', now());

create temporary table lifecycle_soap_document on commit drop as
select jsonb_build_object('schemaVersion', 2, 'scopes', jsonb_build_array(jsonb_build_object(
  'scopeKey', 'default', 'scope', 'default', 'systemLabel', '기본 SOAP',
  'blocks', jsonb_build_array(jsonb_build_object('id', 'paragraph-1', 'type', 'paragraph',
    'props', jsonb_build_object('backgroundColor', 'default', 'textColor', 'default', 'textAlignment', 'left'),
    'content', jsonb_build_array(jsonb_build_object('type', 'text', 'text', 'After restore', 'styles', '{}'::jsonb)),
    'children', '[]'::jsonb))))) as document;
grant select on lifecycle_soap_document to authenticated;

-- Stage 2B in use: the chart is reopened and completed again.
set local role authenticated;
select set_config('request.jwt.claim.sub', '49110000-0000-4000-8000-000000000003', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
do $test$
declare
  w text := 'workspace-clair-cheongdam';
  actor text := '49110000-0000-4000-8000-000000000003';
  e uuid := '96430000-0000-4000-8000-0000000001b1';
  c uuid := '96430000-0000-4000-8000-0000000005b1';
  chart jsonb;
begin
  select value into chart from jsonb_array_elements(public.clair_list_encounter_charts(w, e)) value where value->>'id' = c::text;
  chart := public.clair_reopen_encounter_chart(w, actor, e, c, 'Synthetic reopen before restore', (chart->>'updatedAt')::timestamptz);
  perform public.clair_sign_encounter_chart(w, actor, e, c, (chart->>'updatedAt')::timestamptz);
end;
$test$;
reset role;

--! run-stage2b-restore-script

do $assert$
declare
  v_expected record;
begin
  -- The six functions are the hosted definitions again.
  for v_expected in
    select * from (values
      ('public.clair_save_chart_soap_note_v4_capability_base(text,text,uuid,uuid,jsonb,timestamptz,text,text,text)', '9b3cd627c72845070ea06e42f7627c8d'),
      ('public.clair_save_chart_diagnoses_v2(text,text,uuid,uuid,jsonb,text,uuid[])', 'fb7e51075d5fd506c82b3a8839f405b2'),
      ('public.clair_confirm_chart_order_candidates_for_chart(text,uuid,uuid,uuid,uuid[],text,text)', 'db991259714f55ee1bcff5fd5aa02a48'),
      ('public.clair_confirm_chart_order_candidates_with_actual_for_chart(text,uuid,uuid,uuid,uuid[],text,text,jsonb)', '29ea0be6b927bb72be69b17522beb2f2'),
      ('public.clair_mutate_chart_order_execution_for_chart(text,uuid,uuid,uuid,text,text,integer,jsonb,text)', '902d5bffca5fd6f3ea375395cbc2954c'),
      ('private.clair_get_chart_order_billing_summary_internal(text,uuid)', '2506e3989782932ea317d34018abb14a')
    ) expected(signature, hosted_md5)
  loop
    if md5(pg_get_functiondef(v_expected.signature::regprocedure)) <> v_expected.hosted_md5 then
      raise exception 'function_not_restored: %', v_expected.signature;
    end if;
  end loop;
  -- The stage 2B RPCs are closed to the app.
  if has_function_privilege('authenticated', 'public.clair_reopen_encounter_chart(text,text,uuid,uuid,text,timestamptz,text)', 'execute')
    or has_function_privilege('authenticated', 'public.clair_list_chart_revisions(text,uuid,uuid)', 'execute') then
    raise exception 'stage_2b_rpc_still_open';
  end if;
  -- The legacy order action base has its hosted grant again.
  if not has_function_privilege('authenticated', 'public.clair_save_chart_order_action_a3_base(text,uuid,uuid,text,uuid[])', 'execute') then
    raise exception 'order_action_base_grant_not_restored';
  end if;
end;
$assert$;

-- The amendment path works again and records an `amendment`; the stage 2B rows stay.
set local role authenticated;
do $test$
declare
  w text := 'workspace-clair-cheongdam';
  actor text := '49110000-0000-4000-8000-000000000003';
  e uuid := '96430000-0000-4000-8000-0000000001b1';
  c uuid := '96430000-0000-4000-8000-0000000005b1';
  chart jsonb; saved jsonb;
  doc jsonb := (select document from lifecycle_soap_document);
begin
  select value into chart from jsonb_array_elements(public.clair_list_encounter_charts(w, e)) value where value->>'id' = c::text;
  saved := public.clair_save_chart_soap_note_v4(w, actor, e, c,
    jsonb_build_object('blockDocument', doc, 'subjective', '', 'objective', '', 'assessment', '', 'plan', ''),
    (chart->>'updatedAt')::timestamptz, 'manual_save', null, 'Synthetic amendment after restore');
  if saved->>'status' <> 'amended' then raise exception 'amendment_after_restore: %', saved; end if;
end;
$test$;
reset role;

do $assert$
begin
  if (select array_agg(revision_no || ':' || kind || ':' || change_reason || ':' || (snapshot ? 'diagnosis_assessments') order by revision_no)
    from public.soap_note_revisions where soap_note_id = '96430000-0000-4000-8000-0000000005b1')
    <> array['1:reopen:Synthetic reopen before restore:true', '2:amendment:Synthetic amendment after restore:false'] then
    raise exception 'revisions_after_restore_wrong';
  end if;
end;
$assert$;

select 'PASS chart_lifecycle_2b_restore_contract' as result;
rollback;
