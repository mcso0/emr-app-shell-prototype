\set ON_ERROR_STOP on
-- CHART-PR-043 stage 2A: the Home snapshot bounds presence to today and reports
-- chart_completed_at and the authors of in-progress charts; staff status follows the consultation
-- entry. Run through scripts/test-chart-lifecycle-local.mjs with synthetic rows only.
begin;
set local statement_timeout = '20s';
set local lock_timeout = '3s';

insert into public.patients(id, workspace_id, patient_no, name, species, sex)
values ('96430000-0000-4000-8000-000000000004', 'workspace-clair-cheongdam',
  'LIFECYCLE-043-H', 'Synthetic lifecycle home patient', 'dog', 'unknown');

-- 1 today, charts in progress (two authors) and one completed chart
-- 2 today, every chart completed
-- 3 three days ago, chart in progress, consultation entry still in progress
-- 4 three days ago, every chart completed
-- 5 three days ago, chart in progress, no consultation entry
-- 6 today, the vet's own called visit (staff status)
insert into public.encounters(id, workspace_id, patient_id, primary_veterinarian_id,
  encounter_no, reception_type, status, checked_in_at, started_at, chart_completed_at)
select ('96430000-0000-4000-8000-00000000013' || n)::uuid, 'workspace-clair-cheongdam',
  '96430000-0000-4000-8000-000000000004',
  case when n = 6 then '49110000-0000-4000-8000-000000000003'::uuid else '49110000-0000-4000-8000-000000000006'::uuid end,
  'LIFECYCLE-043-H' || n, 'walk_in', 'in_consultation',
  case when n in (3, 4, 5) then now() - interval '3 days' else now() end,
  case when n in (3, 4, 5) then now() - interval '3 days' else now() end,
  case when n = 2 then now() when n = 4 then now() - interval '3 days' end
from generate_series(1, 6) n;
insert into public.waiting_queue_entries(id, workspace_id, encounter_id, queue_type, status, entered_at, called_at, finished_at)
select ('96430000-0000-4000-8000-00000000023' || n)::uuid, 'workspace-clair-cheongdam',
  ('96430000-0000-4000-8000-00000000013' || n)::uuid, 'consultation',
  case when n in (2, 4) then 'done' else 'in_progress' end,
  case when n in (3, 4) then now() - interval '3 days' else now() end,
  case when n in (3, 4) then now() - interval '3 days' else now() end,
  case when n = 2 then now() when n = 4 then now() - interval '3 days' end
from generate_series(1, 6) n where n <> 5;
insert into public.soap_notes(id, workspace_id, encounter_id, author_user_id, status, signed_at)
values
  ('96430000-0000-4000-8000-000000000531', 'workspace-clair-cheongdam', '96430000-0000-4000-8000-000000000131',
    '49110000-0000-4000-8000-000000000006', 'draft', null),
  ('96430000-0000-4000-8000-000000000532', 'workspace-clair-cheongdam', '96430000-0000-4000-8000-000000000131',
    '49110000-0000-4000-8000-000000000003', 'autosaved', null),
  ('96430000-0000-4000-8000-000000000533', 'workspace-clair-cheongdam', '96430000-0000-4000-8000-000000000131',
    '49110000-0000-4000-8000-000000000003', 'draft', null),
  ('96430000-0000-4000-8000-000000000534', 'workspace-clair-cheongdam', '96430000-0000-4000-8000-000000000131',
    '49110000-0000-4000-8000-000000000007', 'signed', now()),
  ('96430000-0000-4000-8000-000000000535', 'workspace-clair-cheongdam', '96430000-0000-4000-8000-000000000132',
    '49110000-0000-4000-8000-000000000006', 'signed', now()),
  ('96430000-0000-4000-8000-000000000536', 'workspace-clair-cheongdam', '96430000-0000-4000-8000-000000000133',
    '49110000-0000-4000-8000-000000000006', 'draft', null),
  ('96430000-0000-4000-8000-000000000537', 'workspace-clair-cheongdam', '96430000-0000-4000-8000-000000000134',
    '49110000-0000-4000-8000-000000000006', 'signed', now() - interval '3 days'),
  ('96430000-0000-4000-8000-000000000538', 'workspace-clair-cheongdam', '96430000-0000-4000-8000-000000000135',
    '49110000-0000-4000-8000-000000000006', 'draft', null);

-- Staff status needs a called room and a published shift that covers the whole day.
insert into public.encounter_call_events(workspace_id, encounter_id, queue_entry_id, event_type,
  display_text, room_id, room_name, created_by_user_id)
values ('workspace-clair-cheongdam', '96430000-0000-4000-8000-000000000136',
  '96430000-0000-4000-8000-000000000236', 'did_call_requested', 'Synthetic lifecycle call',
  'synthetic-room', 'Synthetic room 1', '49110000-0000-4000-8000-000000000003');
insert into public.hospital_schedule_weeks(id, workspace_id, week_start, publication_state, published_at)
values ('96430000-0000-4000-8000-000000000601', 'workspace-clair-cheongdam',
  date_trunc('week', (now() at time zone 'Asia/Seoul'))::date, 'published', now());
insert into public.hospital_schedule_shifts(workspace_id, schedule_week_id, staff_profile_id,
  shift_date, start_minutes, end_minutes, shift_kind, work_label)
select 'workspace-clair-cheongdam', '96430000-0000-4000-8000-000000000601', profile.id,
  (now() at time zone 'Asia/Seoul')::date, 0, 1440, 'clinical', 'Synthetic lifecycle shift'
from public.hospital_schedule_staff_profiles profile
where profile.workspace_id = 'workspace-clair-cheongdam'
  and profile.membership_id = '49111000-0000-4000-8000-000000000003';
insert into public.hospital_schedule_revisions(id, workspace_id, schedule_week_id, revision_no, state, published_at)
values ('96430000-0000-4000-8000-000000000602', 'workspace-clair-cheongdam',
  '96430000-0000-4000-8000-000000000601', 1, 'published', now());
update public.hospital_schedule_weeks set latest_published_revision_id = '96430000-0000-4000-8000-000000000602'
where id = '96430000-0000-4000-8000-000000000601';
insert into public.hospital_schedule_work_blocks(workspace_id, schedule_revision_id, staff_profile_id,
  shift_date, start_minutes, end_minutes, work_kind, work_label_snapshot)
select 'workspace-clair-cheongdam', '96430000-0000-4000-8000-000000000602', profile.id,
  (now() at time zone 'Asia/Seoul')::date, 0, 1440, 'clinical', 'Synthetic lifecycle block'
from public.hospital_schedule_staff_profiles profile
where profile.workspace_id = 'workspace-clair-cheongdam'
  and profile.membership_id = '49111000-0000-4000-8000-000000000003';

-- The vet reads charts; the second reader (admin role member) has reception only.
update public.workspace_permission_roles role
set permissions = case when membership.user_id = '49110000-0000-4000-8000-000000000003'
  then '{"allowed":["reception:view","chart:view","chart:update"]}'::jsonb
  else '{"allowed":["reception:view"]}'::jsonb end
from public.workspace_membership_permission_role_assignments assignment
join public.user_memberships membership on membership.workspace_id = assignment.workspace_id
  and membership.id = assignment.membership_id
where role.workspace_id = assignment.workspace_id and role.id = assignment.permission_role_id
  and membership.workspace_id = 'workspace-clair-cheongdam'
  and membership.user_id in ('49110000-0000-4000-8000-000000000003', '49110000-0000-4000-8000-000000000002');

set local role authenticated;
select set_config('request.jwt.claim.sub', '49110000-0000-4000-8000-000000000003', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
do $test$
declare
  w text := 'workspace-clair-cheongdam';
  vet text := '49110000-0000-4000-8000-000000000003';
  reception_only text := '49110000-0000-4000-8000-000000000002';
  prefix text := '96430000-0000-4000-8000-00000000013';
  own uuid := '96430000-0000-4000-8000-000000000136';
  today date := (now() at time zone 'Asia/Seoul')::date;
  snapshot jsonb; visit jsonb; staff jsonb; chart jsonb;
  ids text[];
begin
  -- Home, selected day = today.
  snapshot := public.clair_get_home_operations_source_snapshot_v2(w, today, false, false);
  select array_agg(right(r->>'id', 1) order by r->>'id') into ids
  from jsonb_array_elements(snapshot->'encounters') r where r->>'id' like prefix || '%';
  -- 4 (earlier day, completed) and 5 (earlier day, no queue row) are not present.
  if ids is distinct from array['1', '2', '3', '6'] then raise exception 'home_encounter_set: %', ids; end if;

  select r into visit from jsonb_array_elements(snapshot->'encounters') r where r->>'id' = prefix || '1';
  if visit->'open_chart_author_user_ids'
    <> '["49110000-0000-4000-8000-000000000003","49110000-0000-4000-8000-000000000006"]'::jsonb then
    raise exception 'open_chart_authors_wrong: %', visit;
  end if;
  if (select array_agg(k order by k) from jsonb_object_keys(visit) k) <> array[
    'appointment_id', 'assigned_staff_user_ids', 'chart_completed_at', 'checked_in_at', 'checked_in_by_user_id', 'chief_complaint',
    'guardian_id', 'id', 'open_chart_author_user_ids', 'patient_id', 'primary_veterinarian_id',
    'reception_type', 'status', 'visit_purpose', 'workspace_id'] then
    raise exception 'encounter_payload_shape_changed: %', visit;
  end if;
  if (select array_agg(k order by k) from jsonb_object_keys(snapshot) k) <> array[
    'appointments', 'encounters', 'guardians', 'invoice_lines', 'invoices', 'orders', 'patients',
    'user_memberships', 'waiting_queue_entries'] then
    raise exception 'snapshot_payload_shape_changed';
  end if;
  -- chart_completed_at: null while a chart is in progress (1), set for the finished visit (2).
  if visit->'chart_completed_at' <> 'null'::jsonb then raise exception 'in_progress_visit_has_completion_time: %', visit; end if;
  select r into visit from jsonb_array_elements(snapshot->'encounters') r where r->>'id' = prefix || '2';
  if visit->'open_chart_author_user_ids' <> '[]'::jsonb then raise exception 'completed_visit_has_open_authors'; end if;
  if visit->>'chart_completed_at' is null then raise exception 'finished_visit_without_completion_time: %', visit; end if;
  -- The earlier visit with a chart in progress arrives through its queue row.
  select r into visit from jsonb_array_elements(snapshot->'encounters') r where r->>'id' = prefix || '3';
  if visit->'open_chart_author_user_ids' <> '["49110000-0000-4000-8000-000000000006"]'::jsonb then
    raise exception 'carried_over_visit_authors_wrong: %', visit;
  end if;
  if not exists (select 1 from jsonb_array_elements(snapshot->'waiting_queue_entries') r
    where r->>'encounter_id' = prefix || '3' and r->>'queue_type' = 'consultation' and r->>'status' = 'in_progress') then
    raise exception 'carried_over_queue_row_missing';
  end if;

  -- Presence ignores the selected day: today's visits are present on another day.
  snapshot := public.clair_get_home_operations_source_snapshot_v2(w, today - 1, false, false);
  if not exists (select 1 from jsonb_array_elements(snapshot->'encounters') r where r->>'id' = prefix || '1') then
    raise exception 'presence_followed_selected_day';
  end if;
  -- The completed earlier visit is still a source of its own day.
  snapshot := public.clair_get_home_operations_source_snapshot_v2(w, today - 3, true, false);
  if not exists (select 1 from jsonb_array_elements(snapshot->'encounters') r where r->>'id' = prefix || '4') then
    raise exception 'completed_visit_missing_on_its_day';
  end if;

  -- Without chart:view the visit is present but its chart authors are hidden.
  perform set_config('request.jwt.claim.sub', reception_only, true);
  snapshot := public.clair_get_home_operations_source_snapshot_v2(w, today, false, false);
  select r into visit from jsonb_array_elements(snapshot->'encounters') r where r->>'id' = prefix || '1';
  if visit is null or visit->'open_chart_author_user_ids' <> '[]'::jsonb then
    raise exception 'open_chart_authors_leaked: %', visit;
  end if;
  -- chart_completed_at is not chart content: the key is there without chart:view.
  if not (visit ? 'chart_completed_at') or visit->'chart_completed_at' <> 'null'::jsonb then
    raise exception 'reception_only_in_progress_completion_time: %', visit;
  end if;
  select r into visit from jsonb_array_elements(snapshot->'encounters') r where r->>'id' = prefix || '2';
  if visit is null or visit->>'chart_completed_at' is null then
    raise exception 'reception_only_finished_completion_time: %', visit;
  end if;
  if exists (select 1 from jsonb_array_elements(snapshot->'waiting_queue_entries') r where r->>'queue_type' = 'consultation') then
    raise exception 'consultation_queue_leaked';
  end if;
  perform set_config('request.jwt.claim.sub', vet, true);

  -- Staff status: 진료중 only while the consultation entry is in progress.
  -- The v1 reader is read directly: public.staff_current_work_status_snapshot is
  -- security invoker and `authenticated` cannot execute its profile check.
  staff := private.clair_staff_current_work_status_snapshot(w, vet, today);
  if staff->>'state' <> 'in_consultation' or staff->>'detailLabel' <> 'Synthetic room 1' then
    raise exception 'staff_not_in_consultation: %', staff;
  end if;
  chart := public.clair_ensure_encounter_first_chart(w, vet, own);
  perform public.clair_sign_encounter_chart(w, vet, own, (chart->>'id')::uuid, (chart->>'updatedAt')::timestamptz);
  staff := private.clair_staff_current_work_status_snapshot(w, vet, today);
  if staff->>'state' <> 'working' or staff->>'detailLabel' is not null then
    raise exception 'staff_still_in_consultation: %', staff;
  end if;
  -- A new chart opens the visit again, and the vet is 진료중 again.
  perform public.clair_create_encounter_chart(w, vet, own, gen_random_uuid());
  staff := private.clair_staff_current_work_status_snapshot(w, vet, today);
  if staff->>'state' <> 'in_consultation' then
    raise exception 'staff_not_back_in_consultation: %', staff;
  end if;
end;
$test$;
reset role;

-- The v2 schedule reader applies the same rule. It is internal, so it is read
-- directly; auth.uid() still resolves to the vet from the request claim.
do $assert$
declare
  w text := 'workspace-clair-cheongdam';
  vet text := '49110000-0000-4000-8000-000000000003';
  own uuid := '96430000-0000-4000-8000-000000000136';
  today date := (now() at time zone 'Asia/Seoul')::date;
  staff jsonb;
begin
  staff := private.clair_staff_current_work_status_snapshot_v2(w, vet, today);
  if staff->>'state' <> 'in_consultation' or staff->>'detailLabel' <> 'Synthetic room 1' then
    raise exception 'staff_v2_not_in_consultation: %', staff;
  end if;
  update public.waiting_queue_entries set status = 'done', finished_at = now()
  where encounter_id = own and queue_type = 'consultation';
  staff := private.clair_staff_current_work_status_snapshot_v2(w, vet, today);
  if staff->>'state' <> 'working' or staff->>'detailLabel' is not null then
    raise exception 'staff_v2_still_in_consultation: %', staff;
  end if;
  if (select status from public.encounters where id = own) <> 'in_consultation' then
    raise exception 'encounter_status_changed';
  end if;
end;
$assert$;

select 'PASS chart_lifecycle_home_staff_contract' as result;
rollback;
