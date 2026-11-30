\set ON_ERROR_STOP on
-- CHART-PR-043 stage 2B: the late-edit revision follows the Seoul calendar day
-- of the chart's creation, and only a save that changes the chart content
-- keeps one. Run through scripts/test-chart-lifecycle-local.mjs with synthetic
-- rows only.
begin;
set local statement_timeout = '30s';
set local lock_timeout = '3s';

update public.workspace_permission_roles role
set permissions = '{"allowed":["reception:view","chart:view","chart:update"]}'::jsonb
where role.workspace_id = 'workspace-clair-cheongdam' and role.role_key = 'general';

create temporary table lifecycle_soap_documents on commit drop as
select label, jsonb_build_object('schemaVersion', 2, 'scopes', jsonb_build_array(jsonb_build_object(
  'scopeKey', 'default', 'scope', 'default', 'systemLabel', '기본 SOAP',
  'blocks', jsonb_build_array(jsonb_build_object('id', 'paragraph-1', 'type', 'paragraph',
    'props', jsonb_build_object('backgroundColor', 'default', 'textColor', 'default', 'textAlignment', 'left'),
    'content', jsonb_build_array(jsonb_build_object('type', 'text', 'text', 'Late edit ' || label, 'styles', '{}'::jsonb)),
    'children', '[]'::jsonb))))) as document
from unnest(array['a', 'b', 'c']) label;
grant select on lifecycle_soap_documents to authenticated;

insert into public.patients(id, workspace_id, patient_no, name, species, sex)
values ('96430000-0000-4000-8000-00000000000f', 'workspace-clair-cheongdam',
  'LIFECYCLE-043-D', 'Synthetic lifecycle day boundary patient', 'dog', 'unknown');
insert into public.encounters(id, workspace_id, patient_id, primary_veterinarian_id, encounter_no,
  reception_type, status, checked_in_at, started_at)
values ('96430000-0000-4000-8000-0000000001d1', 'workspace-clair-cheongdam',
  '96430000-0000-4000-8000-00000000000f', '49110000-0000-4000-8000-000000000003',
  'LIFECYCLE-043-D1', 'walk_in', 'in_consultation', now() - interval '2 days', now() - interval '2 days');
insert into public.waiting_queue_entries(id, workspace_id, encounter_id, queue_type, status, entered_at, called_at)
values ('96430000-0000-4000-8000-0000000002b1', 'workspace-clair-cheongdam',
  '96430000-0000-4000-8000-0000000001d1', 'consultation', 'in_progress', now() - interval '2 days', now() - interval '2 days');
-- 1 created at 23:59 yesterday, Seoul time     2 created at 00:01 today, Seoul time
-- 3 created two days ago, holds document a     4 created two days ago, for diagnoses
insert into public.soap_notes(id, workspace_id, encounter_id, author_user_id, status, created_at, clinical_at,
  block_document, block_document_schema_version)
select ('96430000-0000-4000-8000-0000000005d' || n)::uuid, 'workspace-clair-cheongdam',
  '96430000-0000-4000-8000-0000000001d1', '49110000-0000-4000-8000-000000000003', 'autosaved',
  case n
    when 1 then ((now() at time zone 'Asia/Seoul')::date::timestamp - interval '1 minute') at time zone 'Asia/Seoul'
    when 2 then ((now() at time zone 'Asia/Seoul')::date::timestamp + interval '1 minute') at time zone 'Asia/Seoul'
    else now() - interval '2 days' end,
  now() - interval '2 days',
  case when n = 3 then (select document->'scopes' from lifecycle_soap_documents where label = 'a') end,
  case when n = 3 then 2 end
from generate_series(1, 4) n;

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
  e uuid := '96430000-0000-4000-8000-0000000001d1';
  prefix text := '96430000-0000-4000-8000-0000000005d';
  chart jsonb; diagnoses jsonb; revisions jsonb;
  step record;
  n integer;
begin
  -- The day is the Seoul calendar day: one minute before midnight is yesterday
  -- (a revision), one minute after is today (none).
  for n in 1..2 loop
    select value into chart from jsonb_array_elements(public.clair_list_encounter_charts(w, e)) value where value->>'id' = prefix || n;
    chart := public.clair_save_chart_soap_note_v4(w, actor, e, (prefix || n)::uuid,
      jsonb_build_object('blockDocument', (select document from lifecycle_soap_documents where label = 'a'),
        'subjective', '', 'objective', '', 'assessment', '', 'plan', ''), (chart->>'updatedAt')::timestamptz);
    if jsonb_array_length(public.clair_list_chart_revisions(w, e, (prefix || n)::uuid)) <> (case when n = 1 then 1 else 0 end) then
      raise exception 'day_boundary_chart_%: %', n, public.clair_list_chart_revisions(w, e, (prefix || n)::uuid);
    end if;
  end loop;

  -- A save that repeats the stored content keeps nothing, whatever the mode;
  -- the first save that changes it keeps exactly one revision for the day.
  select value into chart from jsonb_array_elements(public.clair_list_encounter_charts(w, e)) value where value->>'id' = prefix || '3';
  for step in select * from (values
    (1, 'a', 'autosave', 0), (2, 'a', 'manual_save', 0), (3, 'a', 'autosave', 0),
    (4, 'b', 'autosave', 1), (5, 'b', 'manual_save', 1), (6, 'c', 'autosave', 1), (7, 'a', 'autosave', 1)
  ) v(step_no, label, save_mode, expected_revisions) order by step_no
  loop
    chart := public.clair_save_chart_soap_note_v4(w, actor, e, (prefix || '3')::uuid,
      jsonb_build_object('blockDocument', (select document from lifecycle_soap_documents d where d.label = step.label),
        'subjective', '', 'objective', '', 'assessment', '', 'plan', ''), (chart->>'updatedAt')::timestamptz, step.save_mode);
    if chart->>'status' <> (case when step.save_mode = 'manual_save' then 'draft' else 'autosaved' end) then
      raise exception 'save_step_% status: %', step.step_no, chart->>'status';
    end if;
    revisions := public.clair_list_chart_revisions(w, e, (prefix || '3')::uuid);
    if jsonb_array_length(revisions) <> step.expected_revisions then
      raise exception 'save_step_% revisions: %', step.step_no, jsonb_array_length(revisions);
    end if;
  end loop;
  -- The kept content is what the chart held before the first change.
  if revisions#>'{0,snapshot,block_document}' <> (select document->'scopes' from lifecycle_soap_documents where label = 'a') then
    raise exception 'kept_content_wrong: %', revisions;
  end if;

  -- Diagnoses: the first set is a change.
  diagnoses := public.clair_save_chart_diagnoses_v2(w, actor, e, (prefix || '4')::uuid,
    '[{"diagnosisText":"Synthetic stable diagnosis","diagnosisType":"suspected"}]'::jsonb,
    public.clair_get_chart_diagnosis_assessments(w, e, (prefix || '4')::uuid)->>'version');
  if jsonb_array_length(public.clair_list_chart_revisions(w, e, (prefix || '4')::uuid)) <> 1 then
    raise exception 'first_diagnosis_set_not_kept';
  end if;
end;
$test$;
reset role;

-- ---------------------------------------------------------------------------
-- The next day for chart 4: its revision is now a day old
-- ---------------------------------------------------------------------------

update public.soap_note_revisions set created_at = created_at - interval '1 day'
where soap_note_id = '96430000-0000-4000-8000-0000000005d4';

set local role authenticated;
do $test$
declare
  w text := 'workspace-clair-cheongdam';
  actor text := '49110000-0000-4000-8000-000000000003';
  e uuid := '96430000-0000-4000-8000-0000000001d1';
  c uuid := '96430000-0000-4000-8000-0000000005d4';
  current_set jsonb; diagnoses jsonb; revisions jsonb; same_set jsonb;
  revision_before integer;
begin
  -- The same set again (same ids and values): nothing is kept.
  current_set := public.clair_get_chart_diagnosis_assessments(w, e, c);
  select jsonb_agg(jsonb_build_object('id', a->>'id', 'diagnosisText', a->>'diagnosisText',
      'diagnosisType', a->>'diagnosisType', 'isPrimary', a->'isPrimary', 'isClosed', a->'isClosed') order by ordinality)
    into same_set
  from jsonb_array_elements(current_set->'assessments') with ordinality item(a, ordinality);
  diagnoses := public.clair_save_chart_diagnoses_v2(w, actor, e, c, same_set, current_set->>'version');
  diagnoses := public.clair_save_chart_diagnoses_v2(w, actor, e, c, same_set, diagnoses->>'version');
  if jsonb_array_length(public.clair_list_chart_revisions(w, e, c)) <> 1 then
    raise exception 'unchanged_diagnosis_set_kept: %', public.clair_list_chart_revisions(w, e, c);
  end if;

  -- A changed set keeps exactly one revision, holding the set from before.
  diagnoses := public.clair_save_chart_diagnoses_v2(w, actor, e, c,
    jsonb_set(same_set, '{0,diagnosisType}', '"confirmed"'), diagnoses->>'version');
  diagnoses := public.clair_save_chart_diagnoses_v2(w, actor, e, c,
    jsonb_set(same_set, '{0,diagnosisType}', '"differential"'), diagnoses->>'version');
  revisions := public.clair_list_chart_revisions(w, e, c);
  if jsonb_array_length(revisions) <> 2 or revisions#>>'{0,kind}' <> 'late_edit'
    or revisions#>>'{0,snapshot,diagnosis_assessments,0,diagnosisType}' <> 'suspected'
    or revisions#>>'{0,snapshot,diagnosis_assessments,0,diagnosisText}' <> 'Synthetic stable diagnosis' then
    raise exception 'changed_diagnosis_set_revisions: %', revisions;
  end if;
  if diagnoses#>>'{assessments,0,diagnosisType}' <> 'differential' then
    raise exception 'diagnosis_save_result: %', diagnoses;
  end if;
end;
$test$;
reset role;

do $assert$
begin
  if (select array_agg(right(n.id::text, 1) || ':' || (select count(*) from public.soap_note_revisions r
        where r.soap_note_id = n.id and r.kind = 'late_edit') order by n.id)
    from public.soap_notes n where n.encounter_id = '96430000-0000-4000-8000-0000000001d1')
    <> array['1:1', '2:0', '3:1', '4:2'] then
    raise exception 'unexpected_late_edit_counts';
  end if;
  if exists (select 1 from public.soap_note_revisions r join public.soap_notes n on n.id = r.soap_note_id
    where n.encounter_id = '96430000-0000-4000-8000-0000000001d1' and r.kind <> 'late_edit') then
    raise exception 'unexpected_revision_kind';
  end if;
end;
$assert$;

select 'PASS chart_lifecycle_2b_late_edit_change_contract' as result;
rollback;
