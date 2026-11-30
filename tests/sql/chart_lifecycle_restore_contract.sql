\set ON_ERROR_STOP on
-- CHART-PR-043 stage 2A: supabase/snippets/chart-pr-043_stage2a_restore.sql
-- puts functions, grants and data back, and leaves a row alone when it changed
-- after the transition. Run through scripts/test-chart-lifecycle-local.mjs: the
-- runner replaces each `--! run-restore-script` line with the restore script.
-- Synthetic rows only.
begin;
set local statement_timeout = '30s';
set local lock_timeout = '3s';

insert into public.patients(id, workspace_id, patient_no, name, species, sex)
values ('96430000-0000-4000-8000-000000000007', 'workspace-clair-cheongdam',
  'LIFECYCLE-043-R', 'Synthetic lifecycle restore patient', 'dog', 'unknown');

-- Shaped like the hosted rows of 2026-11-30:
-- 1 completed (paid): chart signed, consultation entry done, billing entry waiting
-- 2 ready_for_billing: chart signed, consultation entry done, billing entry waiting
-- 3 ordered: chart in progress, consultation entry done      (changed after the transition in case 2)
-- 4 ordered: chart in progress, consultation entry in progress
-- 5 in_consultation: chart in progress
-- 6 in_consultation: every chart signed, consultation entry still in progress
-- 7 completed (paid): chart in progress, consultation entry in progress, billing entry waiting
-- 8 ordered: chart in progress, consultation entry done
insert into public.encounters(id, workspace_id, patient_id, primary_veterinarian_id, encounter_no,
  reception_type, status, checked_in_at, started_at, completed_at, chart_completed_at, chart_completed_by_user_id)
select ('96430000-0000-4000-8000-00000000016' || n)::uuid, 'workspace-clair-cheongdam',
  '96430000-0000-4000-8000-000000000007', '49110000-0000-4000-8000-000000000003',
  'LIFECYCLE-043-R' || n, 'walk_in',
  (array['completed', 'ready_for_billing', 'ordered', 'ordered', 'in_consultation', 'in_consultation',
    'completed', 'ordered'])[n],
  '2026-11-20T01:00:00Z'::timestamptz, '2026-11-20T01:10:00Z'::timestamptz,
  case when n in (1, 7) then '2026-11-20T03:00:00Z'::timestamptz end,
  case when n in (1, 2, 3, 8) then '2026-11-20T02:00:00Z'::timestamptz end,
  case when n in (1, 2, 3, 8) then '49110000-0000-4000-8000-000000000003'::uuid end
from generate_series(1, 8) n;
insert into public.waiting_queue_entries(id, workspace_id, encounter_id, queue_type, status,
  entered_at, called_at, finished_at)
select ('96430000-0000-4000-8000-00000000028' || n)::uuid, 'workspace-clair-cheongdam',
  ('96430000-0000-4000-8000-00000000016' || n)::uuid, 'consultation',
  case when n in (1, 2, 3, 8) then 'done' else 'in_progress' end,
  '2026-11-20T01:00:00Z'::timestamptz, '2026-11-20T01:10:00Z'::timestamptz,
  case when n in (1, 2, 3, 8) then '2026-11-20T02:00:00Z'::timestamptz end
from generate_series(1, 8) n;
insert into public.waiting_queue_entries(id, workspace_id, encounter_id, queue_type, status, entered_at)
select ('96430000-0000-4000-8000-00000000029' || n)::uuid, 'workspace-clair-cheongdam',
  ('96430000-0000-4000-8000-00000000016' || n)::uuid, 'billing', 'waiting', '2026-11-20T02:00:00Z'::timestamptz
from unnest(array[1, 2, 7]) n;
insert into public.soap_notes(id, workspace_id, encounter_id, author_user_id, status, signed_at)
select ('96430000-0000-4000-8000-00000000056' || n)::uuid, 'workspace-clair-cheongdam',
  ('96430000-0000-4000-8000-00000000016' || n)::uuid, '49110000-0000-4000-8000-000000000003',
  (array['signed', 'signed', 'draft', 'autosaved', 'draft', 'signed', 'autosaved', 'draft'])[n],
  case when n in (1, 2, 6) then '2026-11-20T02:00:00Z'::timestamptz end
from generate_series(1, 8) n;

update public.workspace_permission_roles role
set permissions = '{"allowed":["chart:view","chart:update"]}'::jsonb
from public.workspace_membership_permission_role_assignments assignment
join public.user_memberships membership on membership.workspace_id = assignment.workspace_id
  and membership.id = assignment.membership_id
where role.workspace_id = assignment.workspace_id and role.id = assignment.permission_role_id
  and membership.workspace_id = 'workspace-clair-cheongdam'
  and membership.user_id = '49110000-0000-4000-8000-000000000003';

-- Every value the transition can change, one line per row. `updated_at` is
-- set by triggers and is not part of a restore.
create temporary view lifecycle_restorable_state as
  select e.id as encounter_id, 'encounter:' || e.id || ':' || e.status || ':' || coalesce(e.chart_completed_at::text, '-')
    || ':' || coalesce(e.chart_completed_by_user_id::text, '-') || ':' || coalesce(e.completed_at::text, '-')
    || ':' || coalesce(e.started_at::text, '-') as line
  from public.encounters e
  union all
  select q.encounter_id, 'queue:' || q.id || ':' || q.status || ':' || coalesce(q.finished_at::text, '-')
  from public.waiting_queue_entries q
  union all
  select s.encounter_id, 'chart:' || s.id || ':' || s.status || ':' || coalesce(s.signed_at::text, '-')
  from public.soap_notes s;

-- ---------------------------------------------------------------------------
-- Case 1: transition, then restore. Everything is back.
-- ---------------------------------------------------------------------------

select set_config('lifecycle.fixture_before', (
  select md5(string_agg(line, '|' order by line)) from lifecycle_restorable_state
  where encounter_id::text like '96430000-0000-4000-8000-00000000016%'), true);

select private.clair_apply_chart_lifecycle_transition() as case_1_transition;

do $assert$
begin
  if exists (select 1 from public.encounters where status in ('ordered', 'ready_for_billing', 'completed')) then
    raise exception 'transition_left_closed_status';
  end if;
  if current_setting('lifecycle.fixture_before') = (
    select md5(string_agg(line, '|' order by line)) from lifecycle_restorable_state
    where encounter_id::text like '96430000-0000-4000-8000-00000000016%') then
    raise exception 'transition_changed_nothing';
  end if;
  -- Chart: 7. Status: 1, 2, 3, 4, 7, 8. Queue entries: 1 billing, 3, 6, 7 consultation and
  -- billing, 8. chart_completed_at: 3, 6, 7, 8.
  if (select array_agg(change || ':' || n order by change) from (
      select change, count(*) n from private.chart_lifecycle_transition_log
      where encounter_id::text like '96430000-0000-4000-8000-00000000016%' group by change) c)
    <> array['chart_completed:1', 'encounter_chart_completion_projected:4', 'encounter_status_normalized:6',
      'queue_entry_projected:6'] then
    raise exception 'unexpected_fixture_log: %', (select array_agg(change || ':' || n order by change) from (
      select change, count(*) n from private.chart_lifecycle_transition_log
      where encounter_id::text like '96430000-0000-4000-8000-00000000016%' group by change) c);
  end if;
  if exists (select 1 from private.chart_lifecycle_transition_log where applied is null or applied = previous) then
    raise exception 'log_without_applied_values';
  end if;
end;
$assert$;

-- Stage 4 dropped clair_complete_chart, which the stage 2A restore grants back:
-- its restore runs first, as in a real rollback.
--! run-stage4-restore-script
--! run-restore-script

do $assert$
declare
  v_expected record;
begin
  -- The fixture rows are back.
  if current_setting('lifecycle.fixture_before') <> (
    select md5(string_agg(line, '|' order by line)) from lifecycle_restorable_state
    where encounter_id::text like '96430000-0000-4000-8000-00000000016%') then
    raise exception 'fixture_not_restored';
  end if;

  -- Every logged row, including the ones the migration's own transition
  -- changed, holds its previous values again.
  if exists (
    select 1 from private.chart_lifecycle_transition_log l
    where case l.change
      when 'chart_completed' then not exists (select 1 from public.soap_notes s where s.id = l.chart_id
        and s.status = l.previous->>'status'
        and s.signed_at is not distinct from (l.previous->>'signed_at')::timestamptz)
      when 'encounter_status_normalized' then not exists (select 1 from public.encounters e where e.id = l.encounter_id
        and e.status = l.previous->>'status')
      when 'encounter_chart_completion_projected' then not exists (select 1 from public.encounters e where e.id = l.encounter_id
        and e.chart_completed_at is not distinct from (l.previous->>'chart_completed_at')::timestamptz
        and e.chart_completed_by_user_id is not distinct from (l.previous->>'chart_completed_by_user_id')::uuid)
      when 'queue_entry_projected' then not exists (select 1 from public.waiting_queue_entries q where q.id = l.queue_entry_id
        and q.status = l.previous->>'status'
        and q.finished_at is not distinct from (l.previous->>'finished_at')::timestamptz)
      else true end
  ) then
    raise exception 'logged_row_not_restored';
  end if;

  -- The twelve functions are the hosted definitions of 2026-11-30 again.
  for v_expected in
    select * from (values
      ('public.clair_sign_encounter_chart(text,text,uuid,uuid,timestamptz,text)', '49612524a5ae0db40854f635f6a63f4d'),
      ('public.clair_create_encounter_chart(text,text,uuid,uuid,timestamptz)', '2d07e01e93972c21b0bb78b3964aac38'),
      ('private.clair_ensure_encounter_first_chart_internal(text,text,uuid)', '218463a0e5df183bd32cc62fec5419c5'),
      ('public.clair_save_billing_payment_status_review_base(text,uuid,uuid,text,text,text)', '7b909433a4414a45aa41319dc4a78b6f'),
      ('public.clair_cancel_reception_encounter(text,text,text,text)', 'ca79cc0b97d2f1339e7452e8b21e92b4'),
      ('private.clair_return_consultation_to_waiting_internal(text,text,uuid)', 'f0c4a1c9bc9e9154991041346825f84f'),
      ('private.clair_get_home_operations_source_snapshot_v2(text,date,boolean,boolean)', '6ecd48416ed8610e04feb56cfe0089db'),
      ('private.clair_staff_current_work_status_snapshot(text,text,date)', '45a85fbd7467ead8eef33d0b4403cde1'),
      ('private.clair_staff_current_work_status_snapshot_v2(text,text,date)', '1fac0c6ba5e5074548538e317489f523'),
      ('public.clair_advanced_chart_transfer(text,text,jsonb)', 'ef60ac1ecb29d6ed046424038f8fc690'),
      ('public.clair_update_reception_encounter(text,text,text,jsonb)', 'b4c07688c35aae73bf6f4c4d8825894c'),
      ('private.clair_list_reception_day_calendar_records_base(text,date)', '2bd92898a0ca1f163d02462127baa821')
    ) expected(signature, hosted_md5)
  loop
    if md5(pg_get_functiondef(v_expected.signature::regprocedure)) <> v_expected.hosted_md5 then
      raise exception 'function_not_restored: %', v_expected.signature;
    end if;
  end loop;
  if not has_function_privilege('authenticated', 'public.clair_complete_chart(text,text,uuid)', 'execute') then
    raise exception 'complete_chart_grant_not_restored';
  end if;
end;
$assert$;

-- ---------------------------------------------------------------------------
-- Case 2: a visit changes after the transition. Restore skips its rows.
-- ---------------------------------------------------------------------------

select set_config('lifecycle.all_before', (
  select md5(string_agg(line, '|' order by line)) from lifecycle_restorable_state
  where encounter_id <> '96430000-0000-4000-8000-000000000163'), true);

select private.clair_apply_chart_lifecycle_transition() as case_2_transition;

-- The transition reopened visit 3 (`ordered`, entry `done` -> `in_progress`).
-- The vet then cancels the call: the visit and its entry are `waiting`.
set local role authenticated;
select set_config('request.jwt.claim.sub', '49110000-0000-4000-8000-000000000003', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
select public.clair_return_consultation_to_waiting('workspace-clair-cheongdam',
  '49110000-0000-4000-8000-000000000003', '96430000-0000-4000-8000-000000000163') ->> 'encounter' is not null as returned_to_waiting;
reset role;

--! run-restore-script

do $assert$
declare
  v_encounter public.encounters;
  v_entry public.waiting_queue_entries;
begin
  -- Every other row is back.
  if current_setting('lifecycle.all_before') <> (
    select md5(string_agg(line, '|' order by line)) from lifecycle_restorable_state
    where encounter_id <> '96430000-0000-4000-8000-000000000163') then
    raise exception 'other_rows_not_restored';
  end if;

  -- Visit 3 keeps its present state: a waiting visit with a waiting entry, which
  -- can be called again. Its previous values (ordered / done / completed at
  -- 02:00) were not written back.
  select * into v_encounter from public.encounters where id = '96430000-0000-4000-8000-000000000163';
  select * into v_entry from public.waiting_queue_entries
  where encounter_id = v_encounter.id and queue_type = 'consultation';
  if v_encounter.status <> 'waiting' or v_encounter.chart_completed_at is not null
    or v_encounter.chart_completed_by_user_id is not null then
    raise exception 'changed_visit_overwritten: % %', v_encounter.status, v_encounter.chart_completed_at;
  end if;
  if v_entry.status <> 'waiting' or v_entry.finished_at is not null then
    raise exception 'changed_queue_entry_overwritten: %', v_entry.status;
  end if;
  if (select status from public.soap_notes where encounter_id = v_encounter.id) <> 'draft' then
    raise exception 'changed_visit_chart_touched';
  end if;
end;
$assert$;

select 'PASS chart_lifecycle_restore_contract' as result;
rollback;
