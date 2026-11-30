\set ON_ERROR_STOP on
-- CHART-PR-043 stage 2B: a completed chart is read-only, an authorized user
-- reopens it with a reason, and the completed content is kept as a revision.
-- Run through scripts/test-chart-lifecycle-local.mjs with synthetic rows only.
begin;
set local statement_timeout = '30s';
set local lock_timeout = '3s';

-- The encounter's completion fields, read as the session owner. It replaces
-- public.clair_get_chart_completion, which stage 4 drops.
create function pg_temp.encounter_completion(p_workspace_id text, p_encounter_id uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select pg_catalog.jsonb_build_object('status', e.status, 'chartCompletedAt', e.chart_completed_at,
    'chartCompletedByUserId', e.chart_completed_by_user_id::text)
  from public.encounters e where e.workspace_id = p_workspace_id and e.id = p_encounter_id
$$;

-- Callers (all active members of workspace-clair-cheongdam):
--   ...0003 주치의 of the visit            ...0006 진료의 (author) of the chart
--   ...0002 permission role `admin` only   ...0007 legacy `hospital_admin` role only
--   ...0008 job position 병원장 only       ...0010 a vet with none of these
update public.workspace_permission_roles role
set permissions = '{"allowed":["reception:view","chart:view","chart:update"]}'::jsonb
where role.workspace_id = 'workspace-clair-cheongdam' and role.role_key in ('general', 'admin');
update public.user_memberships set roles = array['front_desk']
where workspace_id = 'workspace-clair-cheongdam' and user_id = '49110000-0000-4000-8000-000000000002';
update public.user_memberships set roles = array['hospital_admin']
where workspace_id = 'workspace-clair-cheongdam' and user_id = '49110000-0000-4000-8000-000000000007';
update public.workspace_membership_job_position_assignments assignment
set job_position_id = position.id
from public.workspace_job_positions position, public.user_memberships membership
where position.workspace_id = 'workspace-clair-cheongdam' and position.position_key = 'hospital_director'
  and membership.workspace_id = 'workspace-clair-cheongdam'
  and membership.user_id = '49110000-0000-4000-8000-000000000008'
  and assignment.membership_id = membership.id;
-- The 병원장 position starts inactive: an inactive position gives no right.
update public.workspace_job_positions set is_active = false
where workspace_id = 'workspace-clair-cheongdam' and position_key = 'hospital_director';

insert into public.patients(id, workspace_id, patient_no, name, species, sex)
values ('96430000-0000-4000-8000-00000000000a', 'workspace-clair-cheongdam',
  'LIFECYCLE-043-O', 'Synthetic lifecycle reopen patient', 'dog', 'unknown');
insert into public.encounters(id, workspace_id, patient_id, primary_veterinarian_id, encounter_no,
  reception_type, status, checked_in_at, started_at)
values ('96430000-0000-4000-8000-000000000181', 'workspace-clair-cheongdam',
  '96430000-0000-4000-8000-00000000000a', '49110000-0000-4000-8000-000000000003',
  'LIFECYCLE-043-O1', 'walk_in', 'in_consultation', now(), now());
insert into public.waiting_queue_entries(id, workspace_id, encounter_id, queue_type, status, entered_at, called_at)
values ('96430000-0000-4000-8000-0000000002c1', 'workspace-clair-cheongdam',
  '96430000-0000-4000-8000-000000000181', 'consultation', 'in_progress', now(), now());
insert into public.soap_notes(id, workspace_id, encounter_id, author_user_id, status)
values ('96430000-0000-4000-8000-000000000581', 'workspace-clair-cheongdam',
  '96430000-0000-4000-8000-000000000181', '49110000-0000-4000-8000-000000000006', 'draft');
-- An order of the chart, written while it is in progress (the origin guard reads the caller).
select set_config('request.jwt.claim.sub', '49110000-0000-4000-8000-000000000006', true);
insert into public.orders(id, workspace_id, encounter_id, origin_chart_id, order_type, display_name,
  clinical_order_type, execution_mode, status, order_confirmation_status)
values ('96430000-0000-4000-8000-000000000381', 'workspace-clair-cheongdam',
  '96430000-0000-4000-8000-000000000181', '96430000-0000-4000-8000-000000000581',
  'treatment', 'Synthetic reopen order', 'treatment', 'immediate_complete', 'confirmed', 'confirmed');
-- The chart is completed.
update public.soap_notes set status = 'signed', signed_at = now() where id = '96430000-0000-4000-8000-000000000581';
select private.clair_sync_consultation_chart_progress('workspace-clair-cheongdam',
  '96430000-0000-4000-8000-000000000181', '49110000-0000-4000-8000-000000000006');

create temporary table lifecycle_soap_document on commit drop as
select jsonb_build_object('schemaVersion', 2, 'scopes', jsonb_build_array(jsonb_build_object(
  'scopeKey', 'default', 'scope', 'default', 'systemLabel', '기본 SOAP',
  'blocks', jsonb_build_array(jsonb_build_object('id', 'paragraph-1', 'type', 'paragraph',
    'props', jsonb_build_object('backgroundColor', 'default', 'textColor', 'default', 'textAlignment', 'left'),
    'content', jsonb_build_array(jsonb_build_object('type', 'text', 'text', 'After reopen', 'styles', '{}'::jsonb)),
    'children', '[]'::jsonb))))) as document;
grant select on lifecycle_soap_document to authenticated;

-- ---------------------------------------------------------------------------
-- While the chart is completed
-- ---------------------------------------------------------------------------

set local role authenticated;
select set_config('request.jwt.claim.role', 'authenticated', true);
do $test$
declare
  w text := 'workspace-clair-cheongdam';
  e uuid := '96430000-0000-4000-8000-000000000181';
  c uuid := '96430000-0000-4000-8000-000000000581';
  o uuid := '96430000-0000-4000-8000-000000000381';
  primary_vet text := '49110000-0000-4000-8000-000000000003';
  chart jsonb; doc jsonb := (select document from lifecycle_soap_document);
  note jsonb;
  observed text;
  attempt record;
begin
  note := jsonb_build_object('blockDocument', doc, 'subjective', '', 'objective', '', 'assessment', '', 'plan', '');

  -- Refused callers: a vet who is neither 주치의 nor 진료의, and an inactive 병원장 position.
  for attempt in select * from (values ('49110000-0000-4000-8000-000000000010'), ('49110000-0000-4000-8000-000000000008')) v(actor)
  loop
    perform set_config('request.jwt.claim.sub', attempt.actor, true);
    select value into chart from jsonb_array_elements(public.clair_list_encounter_charts(w, e)) value where value->>'id' = c::text;
    observed := null;
    begin perform public.clair_reopen_encounter_chart(w, attempt.actor, e, c, 'Synthetic reason', (chart->>'updatedAt')::timestamptz);
    exception when others then observed := sqlstate || ':' || sqlerrm; end;
    if observed is distinct from '42501:chart_reopen_not_allowed' then
      raise exception 'reopen_by_%: %', right(attempt.actor, 2), coalesce(observed, 'accepted');
    end if;
  end loop;

  perform set_config('request.jwt.claim.sub', primary_vet, true);
  -- The caller must be the actor.
  observed := null;
  begin perform public.clair_reopen_encounter_chart(w, '49110000-0000-4000-8000-000000000006', e, c, 'Synthetic reason', (chart->>'updatedAt')::timestamptz);
  exception when others then observed := sqlstate || ':' || sqlerrm; end;
  if observed is distinct from '42501:actor_mismatch' then raise exception 'reopen_actor_mismatch: %', coalesce(observed, 'accepted'); end if;

  -- Conflict and reason errors.
  for attempt in select * from (values
    ('Synthetic reason', (chart->>'updatedAt')::timestamptz - interval '1 second', 'P0001:soap_note_conflict'),
    ('Synthetic reason', null::timestamptz, 'P0001:soap_note_conflict'),
    (null, (chart->>'updatedAt')::timestamptz, 'P0001:reopen_reason_required'),
    ('   ', (chart->>'updatedAt')::timestamptz, 'P0001:reopen_reason_required'),
    (repeat('가', 2001), (chart->>'updatedAt')::timestamptz, 'P0001:reopen_reason_required')
  ) v(reason, expected_updated_at, expected_error)
  loop
    observed := null;
    begin perform public.clair_reopen_encounter_chart(w, primary_vet, e, c, attempt.reason, attempt.expected_updated_at);
    exception when others then observed := sqlstate || ':' || sqlerrm; end;
    if observed is distinct from attempt.expected_error then
      raise exception 'reopen_expected_%: %', attempt.expected_error, coalesce(observed, 'accepted');
    end if;
  end loop;

  -- Writes are refused while the chart is completed. The old amendment path is closed.
  observed := null;
  begin perform public.clair_save_chart_soap_note_v4(w, primary_vet, e, c, note, (chart->>'updatedAt')::timestamptz,
    'manual_save', null, 'Synthetic amendment reason');
  exception when others then observed := sqlstate || ':' || sqlerrm; end;
  if observed is distinct from 'P0001:signed_chart_read_only' then raise exception 'amendment_save: %', coalesce(observed, 'accepted'); end if;
  observed := null;
  begin perform public.clair_save_chart_soap_note_v4(w, primary_vet, e, c, note, (chart->>'updatedAt')::timestamptz);
  exception when others then observed := sqlstate || ':' || sqlerrm; end;
  if observed is distinct from 'P0001:signed_chart_read_only' then raise exception 'autosave_on_completed: %', coalesce(observed, 'accepted'); end if;
  observed := null;
  begin perform public.clair_save_chart_diagnoses_v2(w, primary_vet, e, c,
    '[{"diagnosisText":"Synthetic lifecycle diagnosis","diagnosisType":"suspected"}]'::jsonb,
    public.clair_get_chart_diagnosis_assessments(w, e, c)->>'version');
  exception when others then observed := sqlstate || ':' || sqlerrm; end;
  if observed is distinct from 'P0001:signed_chart_read_only' then raise exception 'diagnosis_on_completed: %', coalesce(observed, 'accepted'); end if;
  observed := null;
  begin perform public.clair_save_chart_order_draft_for_chart(w, primary_vet, e, c, '{"rows":[],"removedOrderIds":[]}'::jsonb);
  exception when others then observed := sqlstate || ':' || sqlerrm; end;
  if observed is distinct from 'P0001:signed_chart_read_only' then raise exception 'order_draft_on_completed: %', coalesce(observed, 'accepted'); end if;
  observed := null;
  begin perform public.clair_confirm_chart_order_candidates_for_chart(w, primary_vet::uuid, e, c, array[o], '"synthetic-etag"', 'lifecycle-2b-confirm-1');
  exception when others then observed := sqlstate || ':' || sqlerrm; end;
  if observed is distinct from 'P0001:signed_chart_read_only' then raise exception 'confirm_on_completed: %', coalesce(observed, 'accepted'); end if;
  observed := null;
  begin perform public.clair_confirm_chart_order_candidates_with_actual_for_chart(w, primary_vet::uuid, e, c, array[o], '"synthetic-etag"', 'lifecycle-2b-confirm-2', '{}'::jsonb);
  exception when others then observed := sqlstate || ':' || sqlerrm; end;
  if observed is distinct from 'P0001:signed_chart_read_only' then raise exception 'confirm_with_actual_on_completed: %', coalesce(observed, 'accepted'); end if;
  observed := null;
  begin perform public.clair_mutate_chart_order_execution_for_chart(w, primary_vet::uuid, c, o, 'cancel', 'Synthetic cancel reason', 0, '{}'::jsonb, 'lifecycle-2b-mutate-1');
  exception when others then observed := sqlstate || ':' || sqlerrm; end;
  if observed is distinct from 'P0001:signed_chart_read_only' then raise exception 'mutate_on_completed: %', coalesce(observed, 'accepted'); end if;

  if pg_temp.encounter_completion(w, e)->>'chartCompletedAt' is null then raise exception 'refused_calls_changed_projection'; end if;
end;
$test$;
reset role;

do $assert$
begin
  if exists (select 1 from public.soap_note_revisions where soap_note_id = '96430000-0000-4000-8000-000000000581') then
    raise exception 'refused_calls_wrote_revision';
  end if;
  if (select status from public.soap_notes where id = '96430000-0000-4000-8000-000000000581') <> 'signed' then
    raise exception 'refused_calls_changed_chart';
  end if;
end;
$assert$;
-- A signed-in user cannot change a system position, so the fixture clears the claim first.
select set_config('request.jwt.claim.sub', '', true);
update public.workspace_job_positions set is_active = true
where workspace_id = 'workspace-clair-cheongdam' and position_key = 'hospital_director';

-- ---------------------------------------------------------------------------
-- Reopen, write, complete again: once per allowed role
-- ---------------------------------------------------------------------------

set local role authenticated;
do $test$
declare
  w text := 'workspace-clair-cheongdam';
  e uuid := '96430000-0000-4000-8000-000000000181';
  c uuid := '96430000-0000-4000-8000-000000000581';
  o uuid := '96430000-0000-4000-8000-000000000381';
  today date := (now() at time zone 'Asia/Seoul')::date;
  chart jsonb; reopened jsonb; saved jsonb; diagnoses jsonb; visit jsonb;
  doc jsonb := (select document from lifecycle_soap_document);
  observed text;
  actor text;
  first_round boolean := true;
begin
  -- 주치의, 진료의, permission role admin, legacy hospital_admin role, 병원장 position.
  foreach actor in array array['49110000-0000-4000-8000-000000000003', '49110000-0000-4000-8000-000000000006',
    '49110000-0000-4000-8000-000000000002', '49110000-0000-4000-8000-000000000007', '49110000-0000-4000-8000-000000000008']
  loop
    perform set_config('request.jwt.claim.sub', actor, true);
    select value into chart from jsonb_array_elements(public.clair_list_encounter_charts(w, e)) value where value->>'id' = c::text;
    reopened := public.clair_reopen_encounter_chart(w, actor, e, c, '  Synthetic reopen by ' || right(actor, 2) || '  ',
      (chart->>'updatedAt')::timestamptz, 'lifecycle-2b-reopen-' || right(actor, 2));
    if reopened->>'status' <> 'autosaved' or reopened ? 'signedAt' or (reopened->>'auditRecorded')::boolean is not true
      or reopened->>'id' <> c::text or reopened ? 'idempotentReplay' then
      raise exception 'reopen_result_by_%: %', right(actor, 2), reopened;
    end if;

    -- The visit is open again for the readers.
    select r into visit from jsonb_array_elements(public.clair_list_chart_queue(w, today, 200)) r where r->'encounter'->>'id' = e::text;
    if visit->'queueEntry'->>'status' <> 'in_progress' or visit->'queueEntry'->>'finishedAt' is not null
      or visit->'encounter'->>'chartCompletedAt' is not null then
      raise exception 'reopen_not_projected_by_%: %', right(actor, 2), visit;
    end if;

    if first_round then
      -- A second reopen is a replay.
      if (public.clair_reopen_encounter_chart(w, actor, e, c, 'Synthetic replay', (chart->>'updatedAt')::timestamptz)->>'idempotentReplay')::boolean is not true then
        raise exception 'reopen_replay_not_idempotent';
      end if;
      -- Writes are accepted again: record, diagnoses, orders.
      saved := public.clair_save_chart_soap_note_v4(w, actor, e, c,
        jsonb_build_object('blockDocument', doc, 'subjective', '', 'objective', '', 'assessment', '', 'plan', ''),
        (reopened->>'updatedAt')::timestamptz);
      if saved->'blockDocument' <> doc or saved->>'status' <> 'autosaved' then raise exception 'soap_save_after_reopen: %', saved; end if;
      diagnoses := public.clair_save_chart_diagnoses_v2(w, actor, e, c,
        '[{"diagnosisText":"Synthetic lifecycle diagnosis","diagnosisType":"suspected"}]'::jsonb,
        public.clair_get_chart_diagnosis_assessments(w, e, c)->>'version');
      if jsonb_array_length(diagnoses->'assessments') <> 1 then raise exception 'diagnosis_save_after_reopen: %', diagnoses; end if;
      observed := null;
      begin perform public.clair_save_chart_order_draft_for_chart(w, actor, e, c, jsonb_build_object(
        'rows', '[]'::jsonb, 'removedOrderIds', '[]'::jsonb,
        'expectedEtag', public.clair_get_chart_order_draft(w, e)->>'etag'));
      exception when others then observed := sqlstate || ':' || sqlerrm; end;
      if observed is not null then raise exception 'order_draft_after_reopen: %', observed; end if;
      observed := null;
      begin perform public.clair_confirm_chart_order_candidates_for_chart(w, actor::uuid, e, c, array[o], '"synthetic-etag"', 'lifecycle-2b-confirm-3');
      exception when others then observed := sqlstate || ':' || sqlerrm; end;
      if observed is not distinct from 'P0001:signed_chart_read_only' then raise exception 'confirm_after_reopen: %', observed; end if;
      observed := null;
      begin perform public.clair_mutate_chart_order_execution_for_chart(w, actor::uuid, c, o, 'cancel', 'Synthetic cancel reason', -1, '{}'::jsonb, 'lifecycle-2b-mutate-2');
      exception when others then observed := sqlstate || ':' || sqlerrm; end;
      if observed is not distinct from 'P0001:signed_chart_read_only' then raise exception 'mutate_after_reopen: %', observed; end if;
      first_round := false;
    end if;

    -- Completing again finishes the visit again.
    select value into chart from jsonb_array_elements(public.clair_list_encounter_charts(w, e)) value where value->>'id' = c::text;
    if chart->>'status' <> 'autosaved' then raise exception 'chart_not_in_progress_by_%: %', right(actor, 2), chart->>'status'; end if;
    perform public.clair_sign_encounter_chart(w, actor, e, c, (chart->>'updatedAt')::timestamptz);
    select r into visit from jsonb_array_elements(public.clair_list_chart_queue(w, today, 200)) r where r->'encounter'->>'id' = e::text;
    if visit->'queueEntry'->>'status' <> 'done' or visit->'encounter'->>'chartCompletedAt' is null then
      raise exception 'recompletion_not_projected_by_%: %', right(actor, 2), visit;
    end if;
  end loop;
end;
$test$;
reset role;

do $assert$
declare
  c uuid := '96430000-0000-4000-8000-000000000581';
  v_first public.soap_note_revisions;
  v_second public.soap_note_revisions;
begin
  -- One `reopen` revision per reopen, numbered in order, with the caller and the trimmed reason.
  if (select array_agg(revision_no || ':' || kind || ':' || right(changed_by_user_id::text, 2) || ':' || change_reason order by revision_no)
    from public.soap_note_revisions where soap_note_id = c)
    <> array['1:reopen:03:Synthetic reopen by 03', '2:reopen:06:Synthetic reopen by 06', '3:reopen:02:Synthetic reopen by 02',
      '4:reopen:07:Synthetic reopen by 07', '5:reopen:08:Synthetic reopen by 08'] then
    raise exception 'unexpected_revisions: %', (select array_agg(revision_no || ':' || kind || ':' || right(changed_by_user_id::text, 2) || ':' || change_reason order by revision_no)
      from public.soap_note_revisions where soap_note_id = c);
  end if;

  -- The snapshot is the completed content: the chart row plus its diagnosis assessments.
  select * into v_first from public.soap_note_revisions where soap_note_id = c and revision_no = 1;
  select * into v_second from public.soap_note_revisions where soap_note_id = c and revision_no = 2;
  if v_first.snapshot->>'status' <> 'signed' or v_first.snapshot->>'signed_at' is null
    or v_first.snapshot->>'id' <> c::text or v_first.snapshot->'block_document' <> 'null'::jsonb
    or v_first.snapshot->'diagnosis_assessments' <> '[]'::jsonb then
    raise exception 'first_snapshot_wrong: %', v_first.snapshot;
  end if;
  if v_second.snapshot->>'status' <> 'signed'
    or v_second.snapshot->'block_document' <> (select document->'scopes' from lifecycle_soap_document)
    or jsonb_array_length(v_second.snapshot->'diagnosis_assessments') <> 1
    or v_second.snapshot#>>'{diagnosis_assessments,0,diagnosisText}' <> 'Synthetic lifecycle diagnosis' then
    raise exception 'second_snapshot_wrong: %', v_second.snapshot;
  end if;

  -- The chart audit records each reopen; no new audit event type.
  if (select count(*) from public.audit_events where event_type = 'chart.soap_saved' and target_id = c::text
    and after_snapshot->>'mode' = 'reopened') <> 5 then
    raise exception 'reopen_audit_count';
  end if;
  if not exists (select 1 from public.audit_events where target_id = c::text
    and after_snapshot->>'mode' = 'reopened' and request_id = 'lifecycle-2b-reopen-03') then
    raise exception 'reopen_audit_request_id_missing';
  end if;
  if (select status || ':' || (signed_at is not null) from public.soap_notes where id = c) <> 'signed:true' then
    raise exception 'chart_not_completed_at_end';
  end if;
  if (select status from public.encounters where id = '96430000-0000-4000-8000-000000000181') <> 'in_consultation' then
    raise exception 'encounter_status_changed';
  end if;
end;
$assert$;

select 'PASS chart_lifecycle_2b_reopen_contract' as result;
rollback;
