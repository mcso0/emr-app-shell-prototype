\set ON_ERROR_STOP on
-- CHART-PR-043 stage 2A: chart state drives the consultation queue entry and
-- encounters.chart_completed_at. Run through scripts/test-chart-lifecycle-local.mjs
-- in an owned chart_lifecycle_* database with synthetic rows only.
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
values ('96430000-0000-4000-8000-000000000001', 'workspace-clair-cheongdam',
  'LIFECYCLE-043-P', 'Synthetic lifecycle progress patient', 'dog', 'unknown');
-- A: one chart. B: two charts. C: called visit whose entry was left `waiting`.
insert into public.encounters(id, workspace_id, patient_id, primary_veterinarian_id,
  encounter_no, reception_type, status, checked_in_at, started_at)
select ('96430000-0000-4000-8000-00000000010' || n)::uuid, 'workspace-clair-cheongdam',
  '96430000-0000-4000-8000-000000000001', '49110000-0000-4000-8000-000000000003',
  'LIFECYCLE-043-P' || n, 'walk_in', 'in_consultation', now(), now()
from generate_series(1, 3) n;
insert into public.waiting_queue_entries(id, workspace_id, encounter_id, queue_type, status, entered_at, called_at)
select ('96430000-0000-4000-8000-00000000020' || n)::uuid, 'workspace-clair-cheongdam',
  ('96430000-0000-4000-8000-00000000010' || n)::uuid, 'consultation',
  case when n = 3 then 'waiting' else 'in_progress' end, now(), now()
from generate_series(1, 3) n;

update public.workspace_permission_roles role
set permissions = '{"allowed":["chart:view","chart:update","vital:write"]}'::jsonb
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
  a uuid := '96430000-0000-4000-8000-000000000101';
  b uuid := '96430000-0000-4000-8000-000000000102';
  c uuid := '96430000-0000-4000-8000-000000000103';
  today date := (now() at time zone 'Asia/Seoul')::date;
  chart jsonb; second_chart jsonb; signed jsonb; visit jsonb; completion jsonb;
  denied boolean;

  -- The chart queue record of one visit, as the chart screen reads it.
  queue_record text := $q$
    select r from jsonb_array_elements(public.clair_list_chart_queue($1, $2, 200)) r
    where r->'encounter'->>'id' = $3::text
  $q$;
begin
  -- A. One chart in progress: the visit is active.
  chart := public.clair_ensure_encounter_first_chart(w, actor, a);
  if chart->>'status' <> 'draft' then raise exception 'first_chart_not_in_progress'; end if;
  execute queue_record into visit using w, today, a;
  if visit is null or visit->'queueEntry'->>'status' <> 'in_progress'
    or visit->'encounter'->>'chartCompletedAt' is not null then
    raise exception 'active_visit_not_active: %', visit;
  end if;
  perform public.clair_upsert_chart_encounter_vitals(w, actor, a, '{"weightKg": 4.2}'::jsonb);

  -- A. Signing the only chart finishes the visit; the encounter stays called.
  signed := public.clair_sign_encounter_chart(w, actor, a, (chart->>'id')::uuid, (chart->>'updatedAt')::timestamptz);
  if signed->>'status' <> 'signed' then raise exception 'sign_failed'; end if;
  execute queue_record into visit using w, today, a;
  if visit is null or visit->'queueEntry'->>'status' <> 'done'
    or visit->'queueEntry'->>'finishedAt' is null
    or visit->'encounter'->>'chartCompletedAt' is null
    or visit->'encounter'->>'status' <> 'in_consultation' then
    raise exception 'finished_visit_not_finished: %', visit;
  end if;
  completion := pg_temp.encounter_completion(w, a);
  if completion->>'status' <> 'in_consultation' or completion->>'chartCompletedByUserId' <> actor then
    raise exception 'completion_projection_wrong: %', completion;
  end if;

  -- A. All charts completed: the chart vital write is refused.
  denied := false;
  begin perform public.clair_upsert_chart_encounter_vitals(w, actor, a, '{"weightKg": 4.3}'::jsonb);
  exception when others then if sqlerrm = 'stale_status' then denied := true; else raise; end if; end;
  if not denied then raise exception 'vital_accepted_after_completion'; end if;

  -- A. A replayed sign keeps the projection.
  signed := public.clair_sign_encounter_chart(w, actor, a, (chart->>'id')::uuid, (chart->>'updatedAt')::timestamptz);
  if (signed->>'idempotentReplay')::boolean is not true then raise exception 'sign_replay_not_idempotent'; end if;
  execute queue_record into visit using w, today, a;
  if visit->'queueEntry'->>'status' <> 'done' then raise exception 'replay_changed_projection'; end if;

  -- A. A new chart opens the visit again.
  second_chart := public.clair_create_encounter_chart(w, actor, a, '96430000-0000-4000-8000-000000000901');
  execute queue_record into visit using w, today, a;
  if visit is null or visit->'queueEntry'->>'status' <> 'in_progress'
    or visit->'queueEntry'->>'finishedAt' is not null
    or visit->'encounter'->>'chartCompletedAt' is not null then
    raise exception 'new_chart_did_not_reopen: %', visit;
  end if;
  completion := pg_temp.encounter_completion(w, a);
  if completion->>'chartCompletedByUserId' is not null then raise exception 'completion_actor_not_cleared'; end if;
  perform public.clair_upsert_chart_encounter_vitals(w, actor, a, '{"weightKg": 4.4}'::jsonb);
  -- A retried creation is a replay and changes nothing.
  if public.clair_create_encounter_chart(w, actor, a, '96430000-0000-4000-8000-000000000901')->>'id'
    <> second_chart->>'id' then raise exception 'creation_retry_duplicate'; end if;
  perform public.clair_sign_encounter_chart(w, actor, a, (second_chart->>'id')::uuid, (second_chart->>'updatedAt')::timestamptz);
  execute queue_record into visit using w, today, a;
  if visit->'queueEntry'->>'status' <> 'done' or visit->'encounter'->>'chartCompletedAt' is null then
    raise exception 'second_completion_not_projected: %', visit;
  end if;

  -- B. Two charts: the visit stays active until the second is signed.
  chart := public.clair_ensure_encounter_first_chart(w, actor, b);
  second_chart := public.clair_create_encounter_chart(w, actor, b, '96430000-0000-4000-8000-000000000902');
  perform public.clair_sign_encounter_chart(w, actor, b, (chart->>'id')::uuid, (chart->>'updatedAt')::timestamptz);
  execute queue_record into visit using w, today, b;
  if visit is null or visit->'queueEntry'->>'status' <> 'in_progress'
    or visit->'encounter'->>'chartCompletedAt' is not null then
    raise exception 'partly_completed_visit_finished: %', visit;
  end if;
  perform public.clair_sign_encounter_chart(w, actor, b, (second_chart->>'id')::uuid, (second_chart->>'updatedAt')::timestamptz);
  execute queue_record into visit using w, today, b;
  if visit->'queueEntry'->>'status' <> 'done' or visit->'encounter'->>'chartCompletedAt' is null then
    raise exception 'fully_completed_visit_active: %', visit;
  end if;

  -- C. A `waiting` entry is never touched.
  chart := public.clair_ensure_encounter_first_chart(w, actor, c);
  perform public.clair_sign_encounter_chart(w, actor, c, (chart->>'id')::uuid, (chart->>'updatedAt')::timestamptz);

  -- The helper is internal.
  denied := false;
  begin perform private.clair_sync_consultation_chart_progress(w, a, actor::uuid);
  exception when insufficient_privilege then denied := true; end;
  if not denied then raise exception 'helper_executable_by_authenticated'; end if;
end;
$test$;
reset role;

do $assert$
declare
  a uuid := '96430000-0000-4000-8000-000000000101';
  b uuid := '96430000-0000-4000-8000-000000000102';
  c uuid := '96430000-0000-4000-8000-000000000103';
  v_entry public.waiting_queue_entries;
  v_encounter public.encounters;
begin
  if exists (select 1 from public.encounters where id in (a, b, c) and status <> 'in_consultation') then
    raise exception 'encounter_status_changed';
  end if;
  if exists (select 1 from public.encounters where id in (a, b, c) and completed_at is not null) then
    raise exception 'encounter_completed_at_written';
  end if;
  if (select count(*) from public.waiting_queue_entries where encounter_id in (a, b)
    and queue_type = 'consultation' and status = 'done' and finished_at is not null) <> 2 then
    raise exception 'consultation_entries_not_done';
  end if;
  if exists (select 1 from public.waiting_queue_entries where encounter_id in (a, b, c) and queue_type = 'billing') then
    raise exception 'billing_queue_entry_created';
  end if;
  select * into v_entry from public.waiting_queue_entries where encounter_id = c and queue_type = 'consultation';
  if v_entry.status <> 'waiting' or v_entry.finished_at is not null then raise exception 'waiting_entry_touched'; end if;

  -- A voided chart does not count: with the in-progress chart voided, the
  -- remaining completed chart finishes the visit.
  insert into public.soap_notes(id, workspace_id, encounter_id, author_user_id, status)
  values ('96430000-0000-4000-8000-000000000903', 'workspace-clair-cheongdam', b,
    '49110000-0000-4000-8000-000000000003', 'draft');
  perform private.clair_sync_consultation_chart_progress('workspace-clair-cheongdam', b, null);
  select * into v_entry from public.waiting_queue_entries where encounter_id = b and queue_type = 'consultation';
  select * into v_encounter from public.encounters where id = b;
  if v_entry.status <> 'in_progress' or v_entry.finished_at is not null
    or v_encounter.chart_completed_at is not null or v_encounter.chart_completed_by_user_id is not null then
    raise exception 'direct_reopen_not_projected';
  end if;
  update public.soap_notes set status = 'voided' where id = '96430000-0000-4000-8000-000000000903';
  perform private.clair_sync_consultation_chart_progress('workspace-clair-cheongdam', b, null);
  select * into v_entry from public.waiting_queue_entries where encounter_id = b and queue_type = 'consultation';
  select * into v_encounter from public.encounters where id = b;
  if v_entry.status <> 'done' or v_entry.finished_at is null
    or v_encounter.chart_completed_at is null or v_encounter.chart_completed_by_user_id is not null then
    raise exception 'voided_chart_counted';
  end if;

  -- A cancelled entry and an uncalled visit are left alone.
  update public.waiting_queue_entries set status = 'cancelled' where encounter_id = b and queue_type = 'consultation';
  update public.soap_notes set status = 'draft' where id = '96430000-0000-4000-8000-000000000903';
  perform private.clair_sync_consultation_chart_progress('workspace-clair-cheongdam', b, null);
  if (select status from public.waiting_queue_entries where encounter_id = b and queue_type = 'consultation') <> 'cancelled' then
    raise exception 'cancelled_entry_touched';
  end if;
  update public.encounters set status = 'waiting', chart_completed_at = now() where id = c;
  update public.soap_notes set status = 'draft' where encounter_id = c;
  perform private.clair_sync_consultation_chart_progress('workspace-clair-cheongdam', c, null);
  if (select chart_completed_at from public.encounters where id = c) is null then
    raise exception 'uncalled_visit_projected';
  end if;
end;
$assert$;

select 'PASS chart_lifecycle_progress_contract' as result;
rollback;
