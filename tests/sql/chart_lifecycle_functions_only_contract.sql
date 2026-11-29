\set ON_ERROR_STOP on
-- CHART-PR-043 stage 2A: the state between the two migrations is safe. With
-- only *_chart_state_lifecycle.sql applied, no row has changed: a closed visit
-- is still closed, a new chart sign projects, and payment leaves the encounter
-- alone. The transition migration then opens the closed visit.
-- Run through scripts/test-chart-lifecycle-local.mjs with synthetic rows only.
--! functions-migration-only
begin;
set local statement_timeout = '20s';
set local lock_timeout = '3s';

insert into public.patients(id, workspace_id, patient_no, name, species, sex)
values ('96430000-0000-4000-8000-000000000009', 'workspace-clair-cheongdam',
  'LIFECYCLE-043-F', 'Synthetic lifecycle functions-only patient', 'dog', 'unknown');
-- 1 completed (paid): chart signed, consultation entry done, billing entry waiting
-- 2 ready_for_billing: chart signed, consultation entry done, billing entry waiting, invoice to pay
-- 3 in_consultation: called today, invoice to pay
insert into public.encounters(id, workspace_id, patient_id, primary_veterinarian_id, encounter_no,
  reception_type, status, checked_in_at, started_at, completed_at, chart_completed_at, chart_completed_by_user_id)
select ('96430000-0000-4000-8000-00000000017' || n)::uuid, 'workspace-clair-cheongdam',
  '96430000-0000-4000-8000-000000000009', '49110000-0000-4000-8000-000000000003',
  'LIFECYCLE-043-F' || n, 'walk_in',
  (array['completed', 'ready_for_billing', 'in_consultation'])[n],
  case when n = 3 then now() else '2026-11-20T01:00:00Z'::timestamptz end,
  case when n = 3 then now() else '2026-11-20T01:10:00Z'::timestamptz end,
  case when n = 1 then '2026-11-20T03:00:00Z'::timestamptz end,
  case when n < 3 then '2026-11-20T02:00:00Z'::timestamptz end,
  case when n < 3 then '49110000-0000-4000-8000-000000000003'::uuid end
from generate_series(1, 3) n;
insert into public.waiting_queue_entries(id, workspace_id, encounter_id, queue_type, status,
  entered_at, called_at, finished_at)
select ('96430000-0000-4000-8000-0000000002a' || n)::uuid, 'workspace-clair-cheongdam',
  ('96430000-0000-4000-8000-00000000017' || n)::uuid, 'consultation',
  case when n = 3 then 'in_progress' else 'done' end,
  case when n = 3 then now() else '2026-11-20T01:00:00Z'::timestamptz end,
  case when n = 3 then now() else '2026-11-20T01:10:00Z'::timestamptz end,
  case when n < 3 then '2026-11-20T02:00:00Z'::timestamptz end
from generate_series(1, 3) n;
insert into public.waiting_queue_entries(id, workspace_id, encounter_id, queue_type, status, entered_at)
select ('96430000-0000-4000-8000-0000000002b' || n)::uuid, 'workspace-clair-cheongdam',
  ('96430000-0000-4000-8000-00000000017' || n)::uuid, 'billing', 'waiting', '2026-11-20T02:00:00Z'::timestamptz
from generate_series(1, 2) n;
insert into public.soap_notes(id, workspace_id, encounter_id, author_user_id, status, signed_at)
select ('96430000-0000-4000-8000-00000000057' || n)::uuid, 'workspace-clair-cheongdam',
  ('96430000-0000-4000-8000-00000000017' || n)::uuid, '49110000-0000-4000-8000-000000000003',
  'signed', '2026-11-20T02:00:00Z'::timestamptz
from generate_series(1, 2) n;
insert into public.invoices(id, workspace_id, encounter_id, invoice_no, status, payment_state,
  total_amount, subtotal_amount, assigned_to_user_id)
select ('96430000-0000-4000-8000-00000000047' || n)::uuid, 'workspace-clair-cheongdam',
  ('96430000-0000-4000-8000-00000000017' || n)::uuid, 'LIFECYCLE-043-INV-F' || n, 'draft', 'none',
  1000, 1000, '49110000-0000-4000-8000-000000000003'
from generate_series(2, 3) n;

update public.workspace_permission_roles role
set permissions = '{"allowed":["chart:view","chart:update","billing:view","billing:issue"]}'::jsonb
from public.workspace_membership_permission_role_assignments assignment
join public.user_memberships membership on membership.workspace_id = assignment.workspace_id
  and membership.id = assignment.membership_id
where role.workspace_id = assignment.workspace_id and role.id = assignment.permission_role_id
  and membership.workspace_id = 'workspace-clair-cheongdam'
  and membership.user_id = '49110000-0000-4000-8000-000000000003';

-- Every encounter, queue entry and chart that exists before any call.
select set_config('lifecycle.closed_rows_before', (
  select md5(string_agg(line, '|' order by line)) from (
    select 'e:' || e.id || ':' || e.status || ':' || coalesce(e.chart_completed_at::text, '-') as line
    from public.encounters e where e.status in ('ordered', 'ready_for_billing', 'completed')
    union all
    select 's:' || s.id || ':' || s.status from public.soap_notes s
    join public.encounters e on e.id = s.encounter_id where e.status in ('ordered', 'ready_for_billing', 'completed')
  ) closed_rows), true);

-- ---------------------------------------------------------------------------
-- Only the functions migration is applied.
-- ---------------------------------------------------------------------------

do $assert$
begin
  if (select count(*) from private.chart_lifecycle_transition_log) <> 0 then
    raise exception 'transition_ran_with_functions_migration';
  end if;
  if not exists (select 1 from public.encounters where status = 'completed'
    and id <> '96430000-0000-4000-8000-000000000171') then
    raise exception 'rehearsal_closed_visits_missing';
  end if;
end;
$assert$;

set local role authenticated;
select set_config('request.jwt.claim.sub', '49110000-0000-4000-8000-000000000003', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
do $test$
declare
  w text := 'workspace-clair-cheongdam';
  actor text := '49110000-0000-4000-8000-000000000003';
  closed uuid := '96430000-0000-4000-8000-000000000171';
  billing_ready uuid := '96430000-0000-4000-8000-000000000172';
  called uuid := '96430000-0000-4000-8000-000000000173';
  chart jsonb; completion jsonb; payment jsonb;
  observed text;
  n integer;
begin
  -- A closed visit is still closed: its status is unchanged and a chart cannot be added.
  completion := public.clair_get_chart_completion(w, closed);
  if completion->>'status' <> 'completed' then raise exception 'closed_visit_status_changed: %', completion; end if;
  observed := null;
  begin perform public.clair_create_encounter_chart(w, actor, closed, gen_random_uuid());
  exception when others then observed := sqlstate || ':' || sqlerrm; end;
  if observed is distinct from 'P0001:stale_status' then
    raise exception 'closed_visit_chart_create: %', coalesce(observed, 'accepted');
  end if;
  observed := null;
  begin perform public.clair_ensure_encounter_first_chart(w, actor, billing_ready);
  exception when others then observed := sqlstate || ':' || sqlerrm; end;
  if observed is distinct from 'P0001:stale_status' then
    raise exception 'billing_ready_visit_chart_write: %', coalesce(observed, 'accepted');
  end if;

  -- A new sign projects.
  chart := public.clair_ensure_encounter_first_chart(w, actor, called);
  perform public.clair_sign_encounter_chart(w, actor, called, (chart->>'id')::uuid, (chart->>'updatedAt')::timestamptz);
  completion := public.clair_get_chart_completion(w, called);
  if completion->>'status' <> 'in_consultation' or completion->>'chartCompletedAt' is null then
    raise exception 'sign_did_not_project: %', completion;
  end if;

  -- Payment no longer changes the encounter: the called visit (3) and the
  -- visit that was waiting for billing (2).
  for n in 2..3 loop
    payment := public.clair_save_billing_payment_status(w, actor::uuid,
      ('96430000-0000-4000-8000-00000000047' || n)::uuid, 'select_payment_method', 'card');
    payment := public.clair_save_billing_payment_status(w, actor::uuid,
      ('96430000-0000-4000-8000-00000000047' || n)::uuid, 'complete_payment', 'card',
      null, (payment->'invoice'->>'updatedAt')::timestamptz);
    if payment->'invoice'->>'status' <> 'paid' then raise exception 'payment_not_completed: %', payment; end if;
  end loop;
  if public.clair_get_chart_completion(w, called)->>'status' <> 'in_consultation'
    or public.clair_get_chart_completion(w, billing_ready)->>'status' <> 'ready_for_billing' then
    raise exception 'payment_changed_encounter_status';
  end if;
end;
$test$;
reset role;

do $assert$
begin
  -- No closed visit and none of its charts changed (the paid billing-ready
  -- visit keeps its status and completion time).
  if current_setting('lifecycle.closed_rows_before') <> (
    select md5(string_agg(line, '|' order by line)) from (
      select 'e:' || e.id || ':' || e.status || ':' || coalesce(e.chart_completed_at::text, '-') as line
      from public.encounters e where e.status in ('ordered', 'ready_for_billing', 'completed')
      union all
      select 's:' || s.id || ':' || s.status from public.soap_notes s
      join public.encounters e on e.id = s.encounter_id where e.status in ('ordered', 'ready_for_billing', 'completed')
    ) closed_rows) then
    raise exception 'closed_rows_changed_before_transition';
  end if;
  if exists (select 1 from public.encounters where patient_id = '96430000-0000-4000-8000-000000000009'
    and completed_at is distinct from case when id = '96430000-0000-4000-8000-000000000171'
      then '2026-11-20T03:00:00Z'::timestamptz end) then
    raise exception 'payment_wrote_completed_at';
  end if;
  if (select array_agg(right(encounter_id::text, 1) || ':' || queue_type || ':' || status order by encounter_id, queue_type)
    from public.waiting_queue_entries
    where encounter_id in (select id from public.encounters where patient_id = '96430000-0000-4000-8000-000000000009'))
    <> array['1:billing:waiting', '1:consultation:done', '2:billing:done', '2:consultation:done', '3:consultation:done'] then
    raise exception 'unexpected_queue_entries_before_transition';
  end if;
  if (select count(*) from private.chart_lifecycle_transition_log) <> 0 then
    raise exception 'transition_log_written_before_transition';
  end if;
end;
$assert$;

-- ---------------------------------------------------------------------------
-- The transition migration runs.
-- ---------------------------------------------------------------------------

--! run-transition-migration

do $assert$
begin
  if exists (select 1 from public.encounters where status in ('ordered', 'ready_for_billing', 'completed')) then
    raise exception 'closed_status_left_after_transition';
  end if;
  if (select array_agg(right(encounter_id::text, 1) || ':' || queue_type || ':' || status order by encounter_id, queue_type)
    from public.waiting_queue_entries
    where encounter_id in (select id from public.encounters where patient_id = '96430000-0000-4000-8000-000000000009'))
    <> array['1:billing:done', '1:consultation:done', '2:billing:done', '2:consultation:done', '3:consultation:done'] then
    raise exception 'unexpected_queue_entries_after_transition';
  end if;
  if (select count(*) from private.chart_lifecycle_transition_log
    where encounter_id in ('96430000-0000-4000-8000-000000000171', '96430000-0000-4000-8000-000000000172')
      and change = 'encounter_status_normalized') <> 2 then
    raise exception 'transition_log_missing';
  end if;
end;
$assert$;

-- The visit that was closed now accepts a new chart, which opens it again.
set local role authenticated;
do $test$
declare
  completion jsonb;
begin
  perform public.clair_create_encounter_chart('workspace-clair-cheongdam', '49110000-0000-4000-8000-000000000003',
    '96430000-0000-4000-8000-000000000171', gen_random_uuid());
  completion := public.clair_get_chart_completion('workspace-clair-cheongdam', '96430000-0000-4000-8000-000000000171');
  if completion->>'status' <> 'in_consultation' or completion->>'chartCompletedAt' is not null then
    raise exception 'opened_visit_not_in_progress: %', completion;
  end if;
end;
$test$;
reset role;

select 'PASS chart_lifecycle_functions_only_contract' as result;
rollback;
