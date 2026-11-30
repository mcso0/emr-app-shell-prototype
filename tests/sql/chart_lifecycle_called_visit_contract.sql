\set ON_ERROR_STOP on
-- CHART-PR-043 stage 2A: a called visit whose charts are all completed is not a
-- chart copy target, its 접수 정보 cannot be edited, and the reception day
-- calendar reports when it was finished. Run through
-- scripts/test-chart-lifecycle-local.mjs with synthetic rows only.
begin;
set local statement_timeout = '20s';
set local lock_timeout = '3s';

-- The encounter's completion fields, read as the session owner. It replaces
-- public.clair_get_chart_completion, which stage 4 drops.
create function pg_temp.encounter_completion(p_workspace_id text, p_encounter_id uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select pg_catalog.jsonb_build_object('status', e.status, 'chartCompletedAt', e.chart_completed_at,
    'chartCompletedByUserId', e.chart_completed_by_user_id::text)
  from public.encounters e where e.workspace_id = p_workspace_id and e.id = p_encounter_id
$$;

insert into public.patients(id, workspace_id, patient_no, name, species, sex)
values ('96430000-0000-4000-8000-000000000006', 'workspace-clair-cheongdam',
  'LIFECYCLE-043-V', 'Synthetic lifecycle called visit patient', 'dog', 'unknown');
-- 1 today, called, first chart created by the test
-- 2 five days ago, called, every chart completed
-- 3 waiting, not called
-- 4 `ordered`, chart in progress
-- 5 called, no chart
insert into public.encounters(id, workspace_id, patient_id, primary_veterinarian_id, encounter_no,
  reception_type, status, checked_in_at, started_at, chart_completed_at)
select ('96430000-0000-4000-8000-00000000015' || n)::uuid, 'workspace-clair-cheongdam',
  '96430000-0000-4000-8000-000000000006', '49110000-0000-4000-8000-000000000003',
  'LIFECYCLE-043-V' || n, 'walk_in',
  (array['in_consultation', 'in_consultation', 'waiting', 'ordered', 'in_consultation'])[n],
  case when n = 2 then now() - interval '5 days' else now() end,
  case when n = 2 then now() - interval '5 days' when n <> 3 then now() end,
  case when n = 2 then now() - interval '5 days' end
from generate_series(1, 5) n;
insert into public.waiting_queue_entries(id, workspace_id, encounter_id, queue_type, status,
  entered_at, called_at, finished_at)
select ('96430000-0000-4000-8000-00000000026' || n)::uuid, 'workspace-clair-cheongdam',
  ('96430000-0000-4000-8000-00000000015' || n)::uuid, 'consultation',
  (array['in_progress', 'done', 'waiting', 'in_progress', 'in_progress'])[n],
  case when n = 2 then now() - interval '5 days' else now() end,
  case when n = 2 then now() - interval '5 days' when n <> 3 then now() end,
  case when n = 2 then now() - interval '5 days' end
from generate_series(1, 5) n;
insert into public.soap_notes(id, workspace_id, encounter_id, author_user_id, status, signed_at)
values
  ('96430000-0000-4000-8000-000000000552', 'workspace-clair-cheongdam', '96430000-0000-4000-8000-000000000152',
    '49110000-0000-4000-8000-000000000003', 'signed', now() - interval '5 days'),
  ('96430000-0000-4000-8000-000000000554', 'workspace-clair-cheongdam', '96430000-0000-4000-8000-000000000154',
    '49110000-0000-4000-8000-000000000003', 'autosaved', null);

-- Appointment visits of a second patient, for the reception day calendar:
-- 6 called, every chart completed        7 called, chart in progress
insert into public.patients(id, workspace_id, patient_no, name, species, sex)
values ('96430000-0000-4000-8000-000000000008', 'workspace-clair-cheongdam',
  'LIFECYCLE-043-W', 'Synthetic lifecycle appointment patient', 'dog', 'unknown');
insert into public.appointments(id, workspace_id, patient_id, status, scheduled_start_at, created_by_user_id, visit_purpose)
select ('96430000-0000-4000-8000-00000000070' || n)::uuid, 'workspace-clair-cheongdam',
  '96430000-0000-4000-8000-000000000008', 'checked_in', now(),
  '49110000-0000-4000-8000-000000000003', 'Synthetic appointment ' || n
from generate_series(6, 7) n;
insert into public.encounters(id, workspace_id, patient_id, primary_veterinarian_id, encounter_no,
  reception_type, appointment_id, status, checked_in_at, started_at, chart_completed_at)
select ('96430000-0000-4000-8000-00000000015' || n)::uuid, 'workspace-clair-cheongdam',
  '96430000-0000-4000-8000-000000000008', '49110000-0000-4000-8000-000000000003',
  'LIFECYCLE-043-W' || n, 'appointment', ('96430000-0000-4000-8000-00000000070' || n)::uuid,
  'in_consultation', now(), now(), case when n = 6 then now() end
from generate_series(6, 7) n;
insert into public.waiting_queue_entries(id, workspace_id, encounter_id, queue_type, status,
  entered_at, called_at, finished_at)
select ('96430000-0000-4000-8000-00000000026' || n)::uuid, 'workspace-clair-cheongdam',
  ('96430000-0000-4000-8000-00000000015' || n)::uuid, 'consultation',
  case when n = 6 then 'done' else 'in_progress' end, now(), now(), case when n = 6 then now() end
from generate_series(6, 7) n;
insert into public.soap_notes(id, workspace_id, encounter_id, author_user_id, status, signed_at)
values
  ('96430000-0000-4000-8000-000000000556', 'workspace-clair-cheongdam', '96430000-0000-4000-8000-000000000156',
    '49110000-0000-4000-8000-000000000003', 'signed', now()),
  ('96430000-0000-4000-8000-000000000557', 'workspace-clair-cheongdam', '96430000-0000-4000-8000-000000000157',
    '49110000-0000-4000-8000-000000000003', 'draft', null);

update public.workspace_permission_roles role
set permissions = '{"allowed":["reception:view","reception:update","chart:view","chart:update"]}'::jsonb
from public.workspace_membership_permission_role_assignments assignment
join public.user_memberships membership on membership.workspace_id = assignment.workspace_id
  and membership.id = assignment.membership_id
where role.workspace_id = assignment.workspace_id and role.id = assignment.permission_role_id
  and membership.workspace_id = 'workspace-clair-cheongdam'
  and membership.user_id = '49110000-0000-4000-8000-000000000003';

set local role authenticated;
select set_config('request.jwt.claim.sub', '49110000-0000-4000-8000-000000000003', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
do $test$
declare
  w text := 'workspace-clair-cheongdam';
  actor text := '49110000-0000-4000-8000-000000000003';
  prefix text := '96430000-0000-4000-8000-00000000015';
  called uuid := '96430000-0000-4000-8000-000000000151';
  patch jsonb := jsonb_build_object('department', 'Synthetic department',
    'primaryVeterinarianId', '49110000-0000-4000-8000-000000000003', 'memo', 'Synthetic memo');
  chart jsonb; result jsonb;
  observed text;
  n integer;

  -- The suffixes of this patient's visits in the chart copy target list.
  listed text := $q$
    select coalesce(array_agg(right(v->>'id', 1) order by v->>'id'), array[]::text[])
    from jsonb_array_elements(public.clair_advanced_chart_transfer($1, 'visits', '{}'::jsonb)) v
    where v->>'patientId' = '96430000-0000-4000-8000-000000000006'
  $q$;
  ids text[];

  -- chartCompletedAt of one visit as the reception day calendar returns it:
  -- 'missing' without the key, 'null' while a chart is in progress.
  calendar text := $q$
    select case when not (r->'encounter' ? 'chartCompletedAt') then 'missing'
      else coalesce(r->'encounter'->>'chartCompletedAt', 'null') end
    from jsonb_array_elements(public.clair_list_reception_day_calendar($1, $2)->'records') r
    where r->'encounter'->>'id' = $3 and r->'queueEntry'->>'queueType' = 'consultation'
  $q$;
  today date := (now() at time zone 'Asia/Seoul')::date;
  completed_at text;
  encounter_keys text[];
begin
  chart := public.clair_ensure_encounter_first_chart(w, actor, called);

  -- C. Reception day calendar: null while a chart is in progress (walk-in 1,
  --    appointment 7), the completion time for a finished visit (walk-in 2 on
  --    its own day, appointment 6).
  execute calendar into completed_at using w, today, prefix || 1;
  if completed_at is distinct from 'null' then raise exception 'calendar_walk_in_in_progress: %', completed_at; end if;
  execute calendar into completed_at using w, today, prefix || 7;
  if completed_at is distinct from 'null' then raise exception 'calendar_appointment_in_progress: %', completed_at; end if;
  execute calendar into completed_at using w, today - 5, prefix || 2;
  if completed_at is null or completed_at in ('missing', 'null') then
    raise exception 'calendar_walk_in_finished: %', completed_at;
  end if;
  execute calendar into completed_at using w, today, prefix || 6;
  if completed_at is null or completed_at in ('missing', 'null') then
    raise exception 'calendar_appointment_finished: %', completed_at;
  end if;
  -- An old caller is unaffected: every previous key is still there, in the
  -- walk-in branch (1) and in the appointment branch (7).
  for n in 1..7 by 6 loop
    select array_agg(k order by k) into encounter_keys
    from jsonb_array_elements(public.clair_list_reception_day_calendar(w, today)->'records') r,
      jsonb_object_keys(r->'encounter') k
    where r->'encounter'->>'id' = prefix || n;
    if encounter_keys is distinct from array['appointmentId', 'assignedStaffUserIds', 'chartCompletedAt', 'checkedInAt',
      'chiefComplaint', 'completedAt', 'createdAt', 'department', 'durationMinutes', 'encounterNo', 'guardianId',
      'id', 'patientId', 'primaryVeterinarianId', 'receptionMemo', 'receptionType', 'startedAt', 'status',
      'updatedAt', 'visitPurpose', 'workspaceId'] then
      raise exception 'calendar_encounter_keys_changed: %', encounter_keys;
    end if;
  end loop;

  -- A. Listed: chart in progress (1, 4) and the uncalled visit (3).
  --    Not listed: every chart completed (2), called without a chart (5).
  execute listed into ids using w;
  if ids <> array['1', '3', '4'] then raise exception 'copy_targets_initial: %', ids; end if;

  -- B. Accepted while waiting (3) and while a chart is in progress (1, 5 has no finished entry).
  for n in 1..5 by 2 loop
    result := public.clair_update_reception_encounter(w, actor, prefix || n, patch);
    if result->'encounter'->>'department' <> 'Synthetic department' then
      raise exception 'update_case_% not applied: %', n, result;
    end if;
  end loop;

  -- All charts completed: no copy target, 접수 정보 locked.
  perform public.clair_sign_encounter_chart(w, actor, called, (chart->>'id')::uuid, (chart->>'updatedAt')::timestamptz);
  execute listed into ids using w;
  if ids <> array['3', '4'] then raise exception 'copy_targets_after_completion: %', ids; end if;
  execute calendar into completed_at using w, today, prefix || 1;
  if completed_at is null or completed_at in ('missing', 'null')
    or completed_at::timestamptz <> (pg_temp.encounter_completion(w, called)->>'chartCompletedAt')::timestamptz then
    raise exception 'calendar_after_completion: %', completed_at;
  end if;
  for n in 1..2 loop
    observed := null;
    begin perform public.clair_update_reception_encounter(w, actor, prefix || n,
      patch || jsonb_build_object('department', 'Synthetic refused department'));
    exception when others then observed := sqlstate || ':' || sqlerrm; end;
    if observed is distinct from 'P0001:encounter_not_editable' then
      raise exception 'update_case_% after completion: %', n, coalesce(observed, 'accepted');
    end if;
  end loop;

  -- A new chart opens the visit again: copy target and editable again.
  perform public.clair_create_encounter_chart(w, actor, called, gen_random_uuid());
  execute listed into ids using w;
  if ids <> array['1', '3', '4'] then raise exception 'copy_targets_after_new_chart: %', ids; end if;
  execute calendar into completed_at using w, today, prefix || 1;
  if completed_at is distinct from 'null' then raise exception 'calendar_after_new_chart: %', completed_at; end if;
  result := public.clair_update_reception_encounter(w, actor, prefix || 1,
    patch || jsonb_build_object('department', 'Synthetic reopened department'));
  if result->'encounter'->>'department' <> 'Synthetic reopened department' then
    raise exception 'update_after_new_chart not applied: %', result;
  end if;

  -- The existing status rule stays: `ordered` was never editable.
  observed := null;
  begin perform public.clair_update_reception_encounter(w, actor, prefix || 4, patch);
  exception when others then observed := sqlstate || ':' || sqlerrm; end;
  if observed is distinct from 'P0001:encounter_not_editable' then
    raise exception 'update_case_4: %', coalesce(observed, 'accepted');
  end if;
end;
$test$;
reset role;

do $assert$
declare
  visits jsonb;
begin
  if (select array_agg(right(id::text, 1) || ':' || coalesce(department, '-') order by id) from public.encounters
    where patient_id = '96430000-0000-4000-8000-000000000006')
    <> array['1:Synthetic reopened department', '2:-', '3:Synthetic department', '4:-', '5:Synthetic department'] then
    raise exception 'unexpected_departments';
  end if;

  -- Across the workspace: every listed called visit has a chart in progress, so
  -- the visits the transition normalized are not copy targets.
  visits := public.clair_advanced_chart_transfer('workspace-clair-cheongdam', 'visits', '{}'::jsonb);
  if exists (
    select 1 from jsonb_array_elements(visits) v
    where v->>'status' <> 'waiting'
      and not exists (select 1 from public.soap_notes s
        where s.encounter_id = (v->>'id')::uuid and s.status in ('draft', 'autosaved'))
  ) then
    raise exception 'finished_visit_listed_as_copy_target';
  end if;
  if exists (select 1 from jsonb_array_elements(visits) v where v->>'status' not in ('waiting', 'in_consultation', 'ordered')) then
    raise exception 'unexpected_status_listed';
  end if;
end;
$assert$;

select 'PASS chart_lifecycle_called_visit_contract' as result;
rollback;
