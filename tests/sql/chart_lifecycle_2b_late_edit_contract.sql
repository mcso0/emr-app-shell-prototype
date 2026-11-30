\set ON_ERROR_STOP on
-- CHART-PR-043 stage 2B: an edit after the chart's creation day keeps the
-- content from before it, once per chart per Seoul day, and the revision reader
-- returns revisions newest first to members with chart:view.
-- Run through scripts/test-chart-lifecycle-local.mjs with synthetic rows only.
begin;
set local statement_timeout = '30s';
set local lock_timeout = '3s';

-- The vet (general role) reads and writes charts; the admin-role member has reception only.
update public.workspace_permission_roles role
set permissions = case when role.role_key = 'general'
  then '{"allowed":["reception:view","chart:view","chart:update"]}'::jsonb
  else '{"allowed":["reception:view"]}'::jsonb end
where role.workspace_id = 'workspace-clair-cheongdam' and role.role_key in ('general', 'admin');

insert into public.patients(id, workspace_id, patient_no, name, species, sex)
values ('96430000-0000-4000-8000-00000000000b', 'workspace-clair-cheongdam',
  'LIFECYCLE-043-L', 'Synthetic lifecycle late edit patient', 'dog', 'unknown');
insert into public.encounters(id, workspace_id, patient_id, primary_veterinarian_id, encounter_no,
  reception_type, status, checked_in_at, started_at)
values ('96430000-0000-4000-8000-000000000191', 'workspace-clair-cheongdam',
  '96430000-0000-4000-8000-00000000000b', '49110000-0000-4000-8000-000000000003',
  'LIFECYCLE-043-L1', 'walk_in', 'in_consultation', now() - interval '2 days', now() - interval '2 days');
insert into public.waiting_queue_entries(id, workspace_id, encounter_id, queue_type, status, entered_at, called_at)
values ('96430000-0000-4000-8000-0000000002d1', 'workspace-clair-cheongdam',
  '96430000-0000-4000-8000-000000000191', 'consultation', 'in_progress', now() - interval '2 days', now() - interval '2 days');
-- 2 in progress, created two days ago: the record is edited first
-- 3 in progress, created two days ago: the diagnoses are edited first
-- 4 completed two days ago
-- (1 is created today by the test)
insert into public.soap_notes(id, workspace_id, encounter_id, author_user_id, status, signed_at, created_at, clinical_at)
select ('96430000-0000-4000-8000-00000000059' || n)::uuid, 'workspace-clair-cheongdam',
  '96430000-0000-4000-8000-000000000191', '49110000-0000-4000-8000-000000000003',
  case when n = 4 then 'signed' else 'draft' end, case when n = 4 then now() - interval '2 days' end,
  now() - interval '2 days', now() - interval '2 days'
from generate_series(2, 4) n;

create temporary table lifecycle_soap_documents on commit drop as
select label, jsonb_build_object('schemaVersion', 2, 'scopes', jsonb_build_array(jsonb_build_object(
  'scopeKey', 'default', 'scope', 'default', 'systemLabel', '기본 SOAP',
  'blocks', jsonb_build_array(jsonb_build_object('id', 'paragraph-1', 'type', 'paragraph',
    'props', jsonb_build_object('backgroundColor', 'default', 'textColor', 'default', 'textAlignment', 'left'),
    'content', jsonb_build_array(jsonb_build_object('type', 'text', 'text', 'Late edit ' || label, 'styles', '{}'::jsonb)),
    'children', '[]'::jsonb))))) as document
from unnest(array['a', 'b', 'c', 'd']) label;
grant select on lifecycle_soap_documents to authenticated;

-- ---------------------------------------------------------------------------
-- Today
-- ---------------------------------------------------------------------------

set local role authenticated;
select set_config('request.jwt.claim.sub', '49110000-0000-4000-8000-000000000003', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
do $test$
declare
  w text := 'workspace-clair-cheongdam';
  actor text := '49110000-0000-4000-8000-000000000003';
  e uuid := '96430000-0000-4000-8000-000000000191';
  prefix text := '96430000-0000-4000-8000-00000000059';
  chart jsonb; saved jsonb; diagnoses jsonb; revisions jsonb;
  doc_label text;
  observed text;
begin
  -- 1. A chart created today: edits overwrite, no revision.
  chart := public.clair_create_encounter_chart(w, actor, e, '96430000-0000-4000-8000-000000000991');
  foreach doc_label in array array['a', 'b'] loop
    chart := public.clair_save_chart_soap_note_v4(w, actor, e, (chart->>'id')::uuid,
      jsonb_build_object('blockDocument', (select document from lifecycle_soap_documents d where d.label = doc_label),
        'subjective', '', 'objective', '', 'assessment', '', 'plan', ''), (chart->>'updatedAt')::timestamptz);
  end loop;
  if public.clair_list_chart_revisions(w, e, (chart->>'id')::uuid) <> '[]'::jsonb then
    raise exception 'same_day_edit_kept_revision';
  end if;

  -- 2. A chart from an earlier day: the first edit of today keeps the content
  --    from before it; the next saves of today keep nothing more.
  select value into chart from jsonb_array_elements(public.clair_list_encounter_charts(w, e)) value where value->>'id' = prefix || '2';
  foreach doc_label in array array['a', 'b', 'c'] loop
    chart := public.clair_save_chart_soap_note_v4(w, actor, e, (prefix || '2')::uuid,
      jsonb_build_object('blockDocument', (select document from lifecycle_soap_documents d where d.label = doc_label),
        'subjective', '', 'objective', '', 'assessment', '', 'plan', ''), (chart->>'updatedAt')::timestamptz,
      case when doc_label = 'c' then 'manual_save' else 'autosave' end);
  end loop;
  diagnoses := public.clair_save_chart_diagnoses_v2(w, actor, e, (prefix || '2')::uuid,
    '[{"diagnosisText":"Synthetic late diagnosis","diagnosisType":"suspected"}]'::jsonb,
    public.clair_get_chart_diagnosis_assessments(w, e, (prefix || '2')::uuid)->>'version');
  revisions := public.clair_list_chart_revisions(w, e, (prefix || '2')::uuid);
  if jsonb_array_length(revisions) <> 1
    or revisions#>>'{0,kind}' <> 'late_edit' or revisions#>>'{0,revisionNo}' <> '1'
    or revisions#>'{0,reason}' <> 'null'::jsonb
    or revisions#>>'{0,changedByUserId}' <> actor or revisions#>>'{0,changedByDisplayName}' is null
    or revisions#>>'{0,createdAt}' is null or revisions#>>'{0,id}' is null
    -- the content from before the first edit: an empty draft with no diagnoses
    or revisions#>>'{0,snapshot,status}' <> 'draft'
    or revisions#>'{0,snapshot,block_document}' <> 'null'::jsonb
    or revisions#>'{0,snapshot,diagnosis_assessments}' <> '[]'::jsonb then
    raise exception 'late_edit_revision_wrong: %', revisions;
  end if;
  if (select array_agg(k order by k) from jsonb_object_keys(revisions->0) k)
    <> array['changedByDisplayName', 'changedByUserId', 'createdAt', 'id', 'kind', 'reason', 'revisionNo', 'snapshot'] then
    raise exception 'revision_reader_shape: %', revisions->0;
  end if;

  -- 3. A diagnosis save is an edit too.
  diagnoses := public.clair_save_chart_diagnoses_v2(w, actor, e, (prefix || '3')::uuid,
    '[{"diagnosisText":"Synthetic first diagnosis","diagnosisType":"suspected"}]'::jsonb,
    public.clair_get_chart_diagnosis_assessments(w, e, (prefix || '3')::uuid)->>'version');
  diagnoses := public.clair_save_chart_diagnoses_v2(w, actor, e, (prefix || '3')::uuid,
    '[{"diagnosisText":"Synthetic second diagnosis","diagnosisType":"confirmed"}]'::jsonb, diagnoses->>'version');
  saved := public.clair_save_chart_soap_note_v4(w, actor, e, (prefix || '3')::uuid,
    jsonb_build_object('blockDocument', (select document from lifecycle_soap_documents d where d.label = 'a'),
      'subjective', '', 'objective', '', 'assessment', '', 'plan', ''), (diagnoses->'chart'->>'updatedAt')::timestamptz);
  revisions := public.clair_list_chart_revisions(w, e, (prefix || '3')::uuid);
  if jsonb_array_length(revisions) <> 1 or revisions#>>'{0,kind}' <> 'late_edit'
    or revisions#>'{0,snapshot,diagnosis_assessments}' <> '[]'::jsonb then
    raise exception 'diagnosis_late_edit_revision_wrong: %', revisions;
  end if;

  -- 4. A completed chart is not edited, so it never gets a late-edit revision.
  select value into chart from jsonb_array_elements(public.clair_list_encounter_charts(w, e)) value where value->>'id' = prefix || '4';
  observed := null;
  begin perform public.clair_save_chart_soap_note_v4(w, actor, e, (prefix || '4')::uuid,
    jsonb_build_object('blockDocument', (select document from lifecycle_soap_documents d where d.label = 'a'),
      'subjective', '', 'objective', '', 'assessment', '', 'plan', ''), (chart->>'updatedAt')::timestamptz);
  exception when others then observed := sqlstate || ':' || sqlerrm; end;
  if observed is distinct from 'P0001:signed_chart_read_only' then raise exception 'completed_chart_save: %', coalesce(observed, 'accepted'); end if;
  if public.clair_list_chart_revisions(w, e, (prefix || '4')::uuid) <> '[]'::jsonb then
    raise exception 'completed_chart_kept_late_edit';
  end if;

  -- Reopened today: the reopen revision already holds today's earlier content,
  -- so the first save after it keeps nothing more.
  chart := public.clair_reopen_encounter_chart(w, actor, e, (prefix || '4')::uuid, 'Synthetic reopen', (chart->>'updatedAt')::timestamptz);
  chart := public.clair_save_chart_soap_note_v4(w, actor, e, (prefix || '4')::uuid,
    jsonb_build_object('blockDocument', (select document from lifecycle_soap_documents d where d.label = 'a'),
      'subjective', '', 'objective', '', 'assessment', '', 'plan', ''), (chart->>'updatedAt')::timestamptz);
  revisions := public.clair_list_chart_revisions(w, e, (prefix || '4')::uuid);
  if jsonb_array_length(revisions) <> 1 or revisions#>>'{0,kind}' <> 'reopen' or revisions#>>'{0,reason}' <> 'Synthetic reopen' then
    raise exception 'reopen_day_revisions_wrong: %', revisions;
  end if;
end;
$test$;
reset role;

-- ---------------------------------------------------------------------------
-- The next day: every revision above is now a day old
-- ---------------------------------------------------------------------------

update public.soap_note_revisions set created_at = created_at - interval '1 day'
where soap_note_id in ('96430000-0000-4000-8000-000000000592', '96430000-0000-4000-8000-000000000594');

set local role authenticated;
do $test$
declare
  w text := 'workspace-clair-cheongdam';
  actor text := '49110000-0000-4000-8000-000000000003';
  e uuid := '96430000-0000-4000-8000-000000000191';
  prefix text := '96430000-0000-4000-8000-00000000059';
  chart jsonb; revisions jsonb;
  observed text;
  attempt record;
begin
  -- 2. A second revision on the next day; it holds yesterday's last content.
  select value into chart from jsonb_array_elements(public.clair_list_encounter_charts(w, e)) value where value->>'id' = prefix || '2';
  chart := public.clair_save_chart_soap_note_v4(w, actor, e, (prefix || '2')::uuid,
    jsonb_build_object('blockDocument', (select document from lifecycle_soap_documents d where d.label = 'd'),
      'subjective', '', 'objective', '', 'assessment', '', 'plan', ''), (chart->>'updatedAt')::timestamptz);
  chart := public.clair_save_chart_soap_note_v4(w, actor, e, (prefix || '2')::uuid,
    jsonb_build_object('blockDocument', (select document from lifecycle_soap_documents d where d.label = 'a'),
      'subjective', '', 'objective', '', 'assessment', '', 'plan', ''), (chart->>'updatedAt')::timestamptz);
  revisions := public.clair_list_chart_revisions(w, e, (prefix || '2')::uuid);
  -- Newest first.
  if jsonb_array_length(revisions) <> 2
    or revisions#>>'{0,revisionNo}' <> '2' or revisions#>>'{1,revisionNo}' <> '1'
    or revisions#>>'{0,kind}' <> 'late_edit' or revisions#>>'{1,kind}' <> 'late_edit'
    or (revisions#>>'{0,createdAt}')::timestamptz <= (revisions#>>'{1,createdAt}')::timestamptz
    or revisions#>'{0,snapshot,block_document}' <> (select document->'scopes' from lifecycle_soap_documents d where d.label = 'c')
    or jsonb_array_length(revisions#>'{0,snapshot,diagnosis_assessments}') <> 1
    or revisions#>>'{0,snapshot,diagnosis_assessments,0,diagnosisText}' <> 'Synthetic late diagnosis' then
    raise exception 'next_day_revisions_wrong: %', revisions;
  end if;

  -- 4. Reopened yesterday, edited today: a late-edit revision after the reopen one.
  select value into chart from jsonb_array_elements(public.clair_list_encounter_charts(w, e)) value where value->>'id' = prefix || '4';
  chart := public.clair_save_chart_soap_note_v4(w, actor, e, (prefix || '4')::uuid,
    jsonb_build_object('blockDocument', (select document from lifecycle_soap_documents d where d.label = 'b'),
      'subjective', '', 'objective', '', 'assessment', '', 'plan', ''), (chart->>'updatedAt')::timestamptz);
  revisions := public.clair_list_chart_revisions(w, e, (prefix || '4')::uuid);
  if jsonb_array_length(revisions) <> 2 or revisions#>>'{0,kind}' <> 'late_edit' or revisions#>>'{1,kind}' <> 'reopen'
    or revisions#>>'{0,snapshot,status}' <> 'autosaved' or revisions#>>'{1,snapshot,status}' <> 'signed' then
    raise exception 'reopen_then_late_edit_wrong: %', revisions;
  end if;

  -- Reader guards: a chart that is not of this visit, and callers without chart:view.
  observed := null;
  begin perform public.clair_list_chart_revisions(w, e, '96430000-0000-4000-8000-000000000999');
  exception when others then observed := sqlstate || ':' || sqlerrm; end;
  if observed is distinct from 'P0001:chart_unavailable' then raise exception 'reader_unknown_chart: %', coalesce(observed, 'accepted'); end if;
  for attempt in select * from (values
    ('49110000-0000-4000-8000-000000000002', '42501:permission_missing'),          -- member, no chart:view
    ('96430000-0000-4000-8000-0000000000ff', '42501:workspace_membership_missing'), -- not a member
    ('', '42501:unauthenticated')
  ) v(actor, expected_error)
  loop
    perform set_config('request.jwt.claim.sub', attempt.actor, true);
    observed := null;
    begin perform public.clair_list_chart_revisions(w, e, (prefix || '2')::uuid);
    exception when others then observed := sqlstate || ':' || sqlerrm; end;
    if observed is distinct from attempt.expected_error then
      raise exception 'reader_as_%: %', coalesce(nullif(right(attempt.actor, 2), ''), 'anonymous'), coalesce(observed, 'accepted');
    end if;
  end loop;
end;
$test$;
reset role;

do $assert$
declare
  denied boolean := false;
begin
  if (select array_agg(right(soap_note_id::text, 1) || ':' || revision_no || ':' || kind || ':' || coalesce(change_reason, '-')
      || ':' || right(changed_by_user_id::text, 2) order by soap_note_id, revision_no)
    from public.soap_note_revisions
    where soap_note_id in (select id from public.soap_notes where encounter_id = '96430000-0000-4000-8000-000000000191'))
    <> array['2:1:late_edit:-:03', '2:2:late_edit:-:03', '3:1:late_edit:-:03',
      '4:1:reopen:Synthetic reopen:03', '4:2:late_edit:-:03'] then
    raise exception 'unexpected_revision_rows: %', (select array_agg(right(soap_note_id::text, 1) || ':' || revision_no || ':' || kind
      order by soap_note_id, revision_no) from public.soap_note_revisions
      where soap_note_id in (select id from public.soap_notes where encounter_id = '96430000-0000-4000-8000-000000000191'));
  end if;

  -- A writer that does not name a kind still records an amendment; other kinds are refused.
  insert into public.soap_note_revisions(workspace_id, soap_note_id, revision_no, snapshot)
  values ('workspace-clair-cheongdam', '96430000-0000-4000-8000-000000000593', 9, '{}'::jsonb);
  if (select kind from public.soap_note_revisions where soap_note_id = '96430000-0000-4000-8000-000000000593' and revision_no = 9) <> 'amendment' then
    raise exception 'revision_kind_default_wrong';
  end if;
  begin
    insert into public.soap_note_revisions(workspace_id, soap_note_id, revision_no, snapshot, kind)
    values ('workspace-clair-cheongdam', '96430000-0000-4000-8000-000000000593', 10, '{}'::jsonb, 'other');
  exception when check_violation then denied := true; end;
  if not denied then raise exception 'unknown_revision_kind_accepted'; end if;
end;
$assert$;

select 'PASS chart_lifecycle_2b_late_edit_contract' as result;
rollback;
