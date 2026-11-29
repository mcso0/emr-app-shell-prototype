\set ON_ERROR_STOP on
-- CHART-PR-043 stage 2A: the data transition normalizes closed encounters,
-- projects chart state, logs every change, and is idempotent. Run through
-- scripts/test-chart-lifecycle-local.mjs with synthetic rows only. The
-- migration has already run its own transition before this contract starts.
begin;
set local statement_timeout = '20s';
set local lock_timeout = '3s';

insert into public.patients(id, workspace_id, patient_no, name, species, sex)
values ('96430000-0000-4000-8000-000000000005', 'workspace-clair-cheongdam',
  'LIFECYCLE-043-T', 'Synthetic lifecycle transition patient', 'dog', 'unknown');

-- 1 completed (paid), chart in progress, consultation entry in progress, billing entry waiting
-- 2 ready_for_billing, chart signed, consultation entry in progress, billing entry waiting
-- 3 in_consultation, every chart signed, consultation entry in progress
-- 4 in_consultation, chart in progress, consultation entry in progress
-- 5 completed (paid), no chart, consultation entry in progress
-- 6 completed (paid), chart signed, consultation entry done, billing entry waiting
-- 7 ordered, chart in progress, consultation entry done
-- 8 cancelled, chart in progress        9 waiting, not called
insert into public.encounters(id, workspace_id, patient_id, primary_veterinarian_id, encounter_no,
  reception_type, status, checked_in_at, started_at, completed_at, chart_completed_at,
  chart_completed_by_user_id, cancellation_reason)
select ('96430000-0000-4000-8000-00000000014' || n)::uuid, 'workspace-clair-cheongdam',
  '96430000-0000-4000-8000-000000000005', '49110000-0000-4000-8000-000000000003',
  'LIFECYCLE-043-T' || n, 'walk_in',
  (array['completed', 'ready_for_billing', 'in_consultation', 'in_consultation', 'completed',
    'completed', 'ordered', 'cancelled', 'waiting'])[n],
  '2026-11-20T01:00:00Z'::timestamptz, case when n <> 9 then '2026-11-20T01:10:00Z'::timestamptz end,
  case when n in (1, 5, 6) then '2026-11-20T03:00:00Z'::timestamptz end,
  case when n in (2, 6, 7) then '2026-11-20T02:00:00Z'::timestamptz end,
  case when n in (2, 6, 7) then '49110000-0000-4000-8000-000000000003'::uuid end,
  case when n = 8 then 'Synthetic cancellation' end
from generate_series(1, 9) n;
insert into public.waiting_queue_entries(id, workspace_id, encounter_id, queue_type, status,
  entered_at, called_at, finished_at)
select ('96430000-0000-4000-8000-00000000024' || n)::uuid, 'workspace-clair-cheongdam',
  ('96430000-0000-4000-8000-00000000014' || n)::uuid, 'consultation',
  (array['in_progress', 'in_progress', 'in_progress', 'in_progress', 'in_progress',
    'done', 'done', 'cancelled', 'waiting'])[n],
  '2026-11-20T01:00:00Z'::timestamptz, case when n <> 9 then '2026-11-20T01:10:00Z'::timestamptz end,
  case when n in (6, 7, 8) then '2026-11-20T02:00:00Z'::timestamptz end
from generate_series(1, 9) n;
insert into public.waiting_queue_entries(id, workspace_id, encounter_id, queue_type, status, entered_at)
select ('96430000-0000-4000-8000-00000000025' || n)::uuid, 'workspace-clair-cheongdam',
  ('96430000-0000-4000-8000-00000000014' || n)::uuid, 'billing', 'waiting', '2026-11-20T02:00:00Z'::timestamptz
from unnest(array[1, 2, 6]) n;
insert into public.soap_notes(id, workspace_id, encounter_id, author_user_id, status, signed_at)
select ('96430000-0000-4000-8000-00000000054' || n)::uuid, 'workspace-clair-cheongdam',
  ('96430000-0000-4000-8000-00000000014' || n)::uuid, '49110000-0000-4000-8000-000000000003',
  (array['autosaved', 'signed', 'signed', 'draft', null, 'amended', 'draft', 'draft'])[n],
  case when n in (2, 3, 6) then '2026-11-20T02:00:00Z'::timestamptz end
from generate_series(1, 8) n where n <> 5;

select set_config('lifecycle.log_count_before',
  (select count(*)::text from private.chart_lifecycle_transition_log), true);

do $test$
declare
  prefix text := '96430000-0000-4000-8000-00000000014';
  summary jsonb;
  state_after_first text;
  log_count_before bigint := current_setting('lifecycle.log_count_before')::bigint;
  log_count_after_first bigint;
  v_encounter public.encounters;
  v_entry public.waiting_queue_entries;
  v_chart public.soap_notes;
  n integer;
begin
  summary := private.clair_apply_chart_lifecycle_transition();
  if (summary->>'chartsCompleted')::integer <> 1
    or (summary->>'encountersNormalized')::integer <> 5
    or (summary->>'queueEntriesChanged')::integer <> 7
    or (summary->>'encounterChartCompletionChanged')::integer <> 4 then
    raise exception 'unexpected_summary: %', summary;
  end if;

  -- No closed status is left anywhere; uncalled and cancelled visits are untouched.
  if exists (select 1 from public.encounters where status in ('ordered', 'ready_for_billing', 'completed')) then
    raise exception 'closed_status_left';
  end if;
  if (select array_agg(right(id::text, 1) || ':' || status order by id) from public.encounters
    where patient_id = '96430000-0000-4000-8000-000000000005')
    <> array['1:in_consultation', '2:in_consultation', '3:in_consultation', '4:in_consultation',
      '5:in_consultation', '6:in_consultation', '7:in_consultation', '8:cancelled', '9:waiting'] then
    raise exception 'unexpected_encounter_states';
  end if;
  if (select array_agg(right(encounter_id::text, 1) || ':' || status order by encounter_id)
    from public.waiting_queue_entries where queue_type = 'consultation'
      and encounter_id in (select id from public.encounters where patient_id = '96430000-0000-4000-8000-000000000005'))
    <> array['1:done', '2:done', '3:done', '4:in_progress', '5:done', '6:done', '7:in_progress',
      '8:cancelled', '9:waiting'] then
    raise exception 'unexpected_consultation_entries';
  end if;
  -- A paid visit's leftover billing handoff entry is finished; an unpaid one stays.
  if (select array_agg(right(encounter_id::text, 1) || ':' || status order by encounter_id)
    from public.waiting_queue_entries where queue_type = 'billing'
      and encounter_id in (select id from public.encounters where patient_id = '96430000-0000-4000-8000-000000000005'))
    <> array['1:done', '2:waiting', '6:done'] then
    raise exception 'unexpected_billing_entries';
  end if;
  if (select array_agg(right(encounter_id::text, 1) || ':' || status order by encounter_id) from public.soap_notes
    where encounter_id in (select id from public.encounters where patient_id = '96430000-0000-4000-8000-000000000005'))
    <> array['1:signed', '2:signed', '3:signed', '4:draft', '6:amended', '7:draft', '8:draft'] then
    raise exception 'unexpected_chart_states';
  end if;

  -- 1: the chart was completed by the transition, with no completing user.
  select * into v_chart from public.soap_notes where id = (replace(prefix, '14', '54') || 1)::uuid;
  select * into v_encounter from public.encounters where id = (prefix || 1)::uuid;
  select * into v_entry from public.waiting_queue_entries where encounter_id = v_encounter.id and queue_type = 'consultation';
  if v_chart.signed_at is null then raise exception 'transition_chart_without_signed_at'; end if;
  if v_encounter.chart_completed_at <> '2026-11-20T03:00:00Z'::timestamptz
    or v_encounter.chart_completed_by_user_id is not null
    or v_encounter.completed_at <> '2026-11-20T03:00:00Z'::timestamptz then
    raise exception 'legacy_completion_time_wrong: %', v_encounter.chart_completed_at;
  end if;
  if v_entry.finished_at is null then raise exception 'legacy_entry_without_finished_at'; end if;

  -- 2: an existing completion time and user are kept.
  select * into v_encounter from public.encounters where id = (prefix || 2)::uuid;
  if v_encounter.chart_completed_at <> '2026-11-20T02:00:00Z'::timestamptz
    or v_encounter.chart_completed_by_user_id <> '49110000-0000-4000-8000-000000000003' then
    raise exception 'existing_completion_overwritten';
  end if;

  -- 3: an open visit whose charts are all completed is finished now.
  select * into v_encounter from public.encounters where id = (prefix || 3)::uuid;
  if v_encounter.chart_completed_at is null or v_encounter.chart_completed_by_user_id is not null then
    raise exception 'open_completed_visit_not_projected';
  end if;

  -- 4: an open visit with a chart in progress is unchanged and not logged.
  select * into v_encounter from public.encounters where id = (prefix || 4)::uuid;
  if v_encounter.chart_completed_at is not null then raise exception 'open_visit_marked_completed'; end if;
  if exists (select 1 from private.chart_lifecycle_transition_log where encounter_id = (prefix || 4)::uuid) then
    raise exception 'unchanged_visit_logged';
  end if;

  -- 5: a legacy visit with no chart is finished at its payment time.
  select * into v_encounter from public.encounters where id = (prefix || 5)::uuid;
  select * into v_entry from public.waiting_queue_entries where encounter_id = v_encounter.id and queue_type = 'consultation';
  if v_encounter.chart_completed_at <> '2026-11-20T03:00:00Z'::timestamptz
    or v_entry.finished_at <> '2026-11-20T03:00:00Z'::timestamptz then
    raise exception 'legacy_chartless_visit_not_finished';
  end if;

  -- 7: `ordered` was an open state; its chart stays in progress and the visit opens.
  select * into v_encounter from public.encounters where id = (prefix || 7)::uuid;
  select * into v_entry from public.waiting_queue_entries where encounter_id = v_encounter.id and queue_type = 'consultation';
  if v_encounter.chart_completed_at is not null or v_encounter.chart_completed_by_user_id is not null
    or v_entry.finished_at is not null then
    raise exception 'ordered_visit_not_reopened';
  end if;

  -- 8, 9: untouched and not logged.
  if exists (select 1 from private.chart_lifecycle_transition_log
    where encounter_id in ((prefix || 8)::uuid, (prefix || 9)::uuid)) then
    raise exception 'untouched_visit_logged';
  end if;

  -- The log holds the previous values of every change.
  if (select array_agg(right(encounter_id::text, 1) || ':' || change || ':' || coalesce(previous->>'status', '-')
        order by encounter_id, change, previous->>'status')
      from private.chart_lifecycle_transition_log
      where encounter_id in (select id from public.encounters where patient_id = '96430000-0000-4000-8000-000000000005'))
    <> array[
      '1:chart_completed:autosaved',
      '1:encounter_chart_completion_projected:-',
      '1:encounter_status_normalized:completed',
      '1:queue_entry_projected:in_progress',
      '1:queue_entry_projected:waiting',
      '2:encounter_status_normalized:ready_for_billing',
      '2:queue_entry_projected:in_progress',
      '3:encounter_chart_completion_projected:-',
      '3:queue_entry_projected:in_progress',
      '5:encounter_chart_completion_projected:-',
      '5:encounter_status_normalized:completed',
      '5:queue_entry_projected:in_progress',
      '6:encounter_status_normalized:completed',
      '6:queue_entry_projected:waiting',
      '7:encounter_chart_completion_projected:-',
      '7:encounter_status_normalized:ordered',
      '7:queue_entry_projected:done'
    ] then
    raise exception 'unexpected_log_rows';
  end if;
  if not exists (select 1 from private.chart_lifecycle_transition_log
    where encounter_id = (prefix || 7)::uuid and change = 'encounter_chart_completion_projected'
      and (previous->>'chart_completed_at')::timestamptz = '2026-11-20T02:00:00Z'::timestamptz
      and previous->>'chart_completed_by_user_id' = '49110000-0000-4000-8000-000000000003') then
    raise exception 'log_previous_values_missing';
  end if;
  -- ... and the values the transition left, which a restore compares against.
  if not exists (select 1 from private.chart_lifecycle_transition_log
    where encounter_id = (prefix || 7)::uuid and change = 'queue_entry_projected'
      and applied = '{"status": "in_progress", "finished_at": null}'::jsonb) then
    raise exception 'log_applied_queue_values_missing';
  end if;
  if not exists (select 1 from private.chart_lifecycle_transition_log
    where encounter_id = (prefix || 7)::uuid and change = 'encounter_chart_completion_projected'
      and applied = '{"status": "in_consultation", "chart_completed_at": null, "chart_completed_by_user_id": null}'::jsonb) then
    raise exception 'log_applied_completion_values_missing';
  end if;
  if not exists (select 1 from private.chart_lifecycle_transition_log l
    join public.soap_notes s on s.id = l.chart_id
    where l.encounter_id = (prefix || 1)::uuid and l.change = 'chart_completed'
      and l.applied->>'status' = 'signed' and (l.applied->>'signed_at')::timestamptz = s.signed_at) then
    raise exception 'log_applied_chart_values_missing';
  end if;
  if exists (select 1 from private.chart_lifecycle_transition_log
    where (change = 'encounter_status_normalized') <> (applied = '{"status": "in_consultation"}'::jsonb)) then
    raise exception 'log_applied_status_values_wrong';
  end if;
  if exists (select 1 from private.chart_lifecycle_transition_log
    where (change = 'chart_completed') <> (chart_id is not null)
      or (change = 'queue_entry_projected') <> (queue_entry_id is not null)) then
    raise exception 'log_target_columns_wrong';
  end if;

  -- A second run changes nothing.
  select count(*) into log_count_after_first from private.chart_lifecycle_transition_log;
  if log_count_after_first - log_count_before <> 17 then raise exception 'log_row_count: %', log_count_after_first - log_count_before; end if;
  select md5(string_agg(row_text, '|' order by row_text)) into state_after_first from (
    select e::text as row_text from public.encounters e
    union all select q::text from public.waiting_queue_entries q
    union all select s::text from public.soap_notes s
  ) rows;
  summary := private.clair_apply_chart_lifecycle_transition();
  if (summary->>'chartsCompleted')::integer <> 0 or (summary->>'encountersNormalized')::integer <> 0
    or (summary->>'queueEntriesChanged')::integer <> 0
    or (summary->>'encounterChartCompletionChanged')::integer <> 0 then
    raise exception 'second_run_changed_rows: %', summary;
  end if;
  if (select count(*) from private.chart_lifecycle_transition_log) <> log_count_after_first then
    raise exception 'second_run_logged_rows';
  end if;
  if state_after_first <> (select md5(string_agg(row_text, '|' order by row_text)) from (
    select e::text as row_text from public.encounters e
    union all select q::text from public.waiting_queue_entries q
    union all select s::text from public.soap_notes s
  ) rows) then
    raise exception 'second_run_changed_state';
  end if;
end;
$test$;

-- The encounter-level completion RPC and the transition are closed to app roles.
set local role authenticated;
select set_config('request.jwt.claim.sub', '49110000-0000-4000-8000-000000000003', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
do $test$
declare
  denied boolean;
begin
  if has_function_privilege('authenticated', 'public.clair_complete_chart(text, text, uuid)', 'execute')
    or has_function_privilege('anon', 'public.clair_complete_chart(text, text, uuid)', 'execute') then
    raise exception 'complete_chart_executable_by_app_role';
  end if;
  denied := false;
  begin perform public.clair_complete_chart('workspace-clair-cheongdam',
    '49110000-0000-4000-8000-000000000003', '96430000-0000-4000-8000-000000000144');
  exception when insufficient_privilege then denied := true; end;
  if not denied then raise exception 'complete_chart_called_by_authenticated'; end if;

  denied := false;
  begin perform private.clair_apply_chart_lifecycle_transition();
  exception when insufficient_privilege then denied := true; end;
  if not denied then raise exception 'transition_called_by_authenticated'; end if;

  denied := false;
  begin perform 1 from private.chart_lifecycle_transition_log limit 1;
  exception when insufficient_privilege then denied := true; end;
  if not denied then raise exception 'transition_log_readable_by_authenticated'; end if;
end;
$test$;
reset role;

select 'PASS chart_lifecycle_transition_contract' as result;
rollback;
