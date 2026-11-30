\set ON_ERROR_STOP on
-- CHART-PR-043 stage 2A: paying an invoice does not change the encounter, the
-- in-progress chart stays writable, and the last payment of a visit finishes
-- its billing handoff entry. Run through scripts/test-chart-lifecycle-local.mjs
-- with synthetic rows only.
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
values ('96430000-0000-4000-8000-000000000002', 'workspace-clair-cheongdam',
  'LIFECYCLE-043-B', 'Synthetic lifecycle payment patient', 'dog', 'unknown');
-- 1 two invoices, billing handoff entry waiting
-- 2 one invoice, billing handoff entry waiting
-- 3 one invoice, no billing handoff entry
insert into public.encounters(id, workspace_id, patient_id, primary_veterinarian_id,
  encounter_no, reception_type, status, checked_in_at, started_at)
select ('96430000-0000-4000-8000-00000000011' || n)::uuid, 'workspace-clair-cheongdam',
  '96430000-0000-4000-8000-000000000002', '49110000-0000-4000-8000-000000000003',
  'LIFECYCLE-043-B' || n, 'walk_in', 'in_consultation', now(), now()
from generate_series(1, 3) n;
insert into public.waiting_queue_entries(id, workspace_id, encounter_id, queue_type, status, entered_at, called_at)
select ('96430000-0000-4000-8000-00000000021' || n)::uuid, 'workspace-clair-cheongdam',
  ('96430000-0000-4000-8000-00000000011' || n)::uuid, 'consultation', 'in_progress', now(), now()
from generate_series(1, 3) n;
insert into public.waiting_queue_entries(id, workspace_id, encounter_id, queue_type, status, entered_at)
select ('96430000-0000-4000-8000-00000000027' || n)::uuid, 'workspace-clair-cheongdam',
  ('96430000-0000-4000-8000-00000000011' || n)::uuid, 'billing', 'waiting', now()
from generate_series(1, 2) n;
insert into public.invoices(id, workspace_id, encounter_id, invoice_no, status, payment_state,
  total_amount, subtotal_amount, assigned_to_user_id)
select ('96430000-0000-4000-8000-000000004' || k)::uuid, 'workspace-clair-cheongdam',
  ('96430000-0000-4000-8000-0000000001' || left(k, 2))::uuid, 'LIFECYCLE-043-INV-' || k, 'draft', 'none',
  1000, 1000, '49110000-0000-4000-8000-000000000003'
from unnest(array['111', '112', '121', '131']) k;

update public.workspace_permission_roles role
set permissions = '{"allowed":["chart:view","chart:update","billing:view","billing:issue"]}'::jsonb
from public.workspace_membership_permission_role_assignments assignment
join public.user_memberships membership on membership.workspace_id = assignment.workspace_id
  and membership.id = assignment.membership_id
where role.workspace_id = assignment.workspace_id and role.id = assignment.permission_role_id
  and membership.workspace_id = 'workspace-clair-cheongdam'
  and membership.user_id = '49110000-0000-4000-8000-000000000003';

-- The three encounter rows as they are before any payment.
select set_config('lifecycle.encounters_before', (
  select md5(string_agg(e::text, '|' order by e.id)) from public.encounters e
  where e.patient_id = '96430000-0000-4000-8000-000000000002'), true);

create temporary table lifecycle_billing_entry_steps(step text primary key, entries text[]) on commit drop;
grant select, insert on lifecycle_billing_entry_steps to authenticated;

set local role authenticated;
select set_config('request.jwt.claim.sub', '49110000-0000-4000-8000-000000000003', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
do $test$
declare
  w text := 'workspace-clair-cheongdam';
  actor text := '49110000-0000-4000-8000-000000000003';
  e uuid := '96430000-0000-4000-8000-000000000111';
  chart jsonb; saved jsonb; payment jsonb; doc jsonb; completion jsonb;
  invoice_suffix text;
begin
  chart := public.clair_ensure_encounter_first_chart(w, actor, e);

  -- Each step pays one invoice; the reception queue shows the handoff entries after it.
  foreach invoice_suffix in array array['111', '112', '121', '131'] loop
    if invoice_suffix = '112' then
      -- Left unpaid first: an `issued` invoice is still to be collected.
      perform public.clair_save_billing_payment_status(w, actor::uuid,
        ('96430000-0000-4000-8000-000000004' || invoice_suffix)::uuid, 'mark_unpaid', 'card', 'Synthetic unpaid reason');
      insert into lifecycle_billing_entry_steps
      select 'unpaid-' || invoice_suffix, coalesce(array_agg(right(r->'encounter'->>'id', 1) || ':' || (r->'queueEntry'->>'status')
        order by r->'encounter'->>'id'), array[]::text[])
      from jsonb_array_elements(public.clair_list_reception_queue(w, (now() at time zone 'Asia/Seoul')::date, 200)) r
      where r->'encounter'->>'patientId' = '96430000-0000-4000-8000-000000000002' and r->'queueEntry'->>'queueType' = 'billing';
    end if;
    payment := public.clair_save_billing_payment_status(w, actor::uuid,
      ('96430000-0000-4000-8000-000000004' || invoice_suffix)::uuid, 'select_payment_method', 'card');
    payment := public.clair_save_billing_payment_status(w, actor::uuid,
      ('96430000-0000-4000-8000-000000004' || invoice_suffix)::uuid, 'complete_payment', 'card',
      null, (payment->'invoice'->>'updatedAt')::timestamptz);
    if payment->'invoice'->>'status' <> 'paid' then raise exception 'payment_not_completed: %', payment; end if;
    insert into lifecycle_billing_entry_steps
    select 'paid-' || invoice_suffix, coalesce(array_agg(right(r->'encounter'->>'id', 1) || ':' || (r->'queueEntry'->>'status')
      order by r->'encounter'->>'id'), array[]::text[])
    from jsonb_array_elements(public.clair_list_reception_queue(w, (now() at time zone 'Asia/Seoul')::date, 200)) r
    where r->'encounter'->>'patientId' = '96430000-0000-4000-8000-000000000002' and r->'queueEntry'->>'queueType' = 'billing';
  end loop;

  -- The encounter is still called and nothing marked the charts completed.
  completion := pg_temp.encounter_completion(w, e);
  if completion->>'status' <> 'in_consultation' or completion->>'chartCompletedAt' is not null then
    raise exception 'payment_changed_encounter: %', completion;
  end if;

  -- The in-progress chart is still writable after the payment.
  doc := jsonb_build_object('schemaVersion', 2, 'scopes', jsonb_build_array(jsonb_build_object(
    'scopeKey', 'default', 'scope', 'default', 'systemLabel', '기본 SOAP',
    'blocks', jsonb_build_array(jsonb_build_object('id', 'paragraph-1', 'type', 'paragraph',
      'props', jsonb_build_object('backgroundColor', 'default', 'textColor', 'default', 'textAlignment', 'left'),
      'content', jsonb_build_array(jsonb_build_object('type', 'text', 'text', 'After payment', 'styles', '{}'::jsonb)),
      'children', '[]'::jsonb)))));
  saved := public.clair_save_chart_soap_note_v4(w, actor, e, (chart->>'id')::uuid,
    jsonb_build_object('blockDocument', doc, 'subjective', '', 'objective', '', 'assessment', '', 'plan', ''),
    (chart->>'updatedAt')::timestamptz);
  if saved->'blockDocument' <> doc or saved->>'status' not in ('draft', 'autosaved') then
    raise exception 'soap_save_after_payment_failed: %', saved;
  end if;
end;
$test$;
reset role;

do $assert$
declare
  v_step record;
begin
  -- The 수납대기 handoff rows the reception queue showed after each step:
  -- visit 1 leaves after its second payment, visit 2 after its only payment.
  for v_step in
    select * from (values
      ('paid-111', array['1:waiting', '2:waiting']),
      ('unpaid-112', array['1:waiting', '2:waiting']),
      ('paid-112', array['2:waiting']),
      ('paid-121', array[]::text[]),
      ('paid-131', array[]::text[])
    ) expected(step, entries)
  loop
    if (select entries from lifecycle_billing_entry_steps where step = v_step.step) is distinct from v_step.entries then
      raise exception 'billing_handoff_after_%: %', v_step.step,
        (select entries from lifecycle_billing_entry_steps where step = v_step.step);
    end if;
  end loop;

  if (select array_agg(right(encounter_id::text, 1) || ':' || status || ':' || (finished_at is not null) order by encounter_id)
    from public.waiting_queue_entries where queue_type = 'billing'
      and encounter_id in (select id from public.encounters where patient_id = '96430000-0000-4000-8000-000000000002'))
    <> array['1:done:true', '2:done:true'] then
    raise exception 'unexpected_billing_entries';
  end if;
  -- Payment did not create a billing entry and did not touch the consultation entries.
  if (select count(*) from public.waiting_queue_entries where queue_type = 'consultation' and status = 'in_progress'
      and finished_at is null
      and encounter_id in (select id from public.encounters where patient_id = '96430000-0000-4000-8000-000000000002')) <> 3 then
    raise exception 'consultation_entry_changed';
  end if;

  -- No encounter row was written by any payment.
  if (select md5(string_agg(e::text, '|' order by e.id)) from public.encounters e
    where e.patient_id = '96430000-0000-4000-8000-000000000002')
    <> current_setting('lifecycle.encounters_before') then
    raise exception 'encounter_row_written_by_payment';
  end if;
  if exists (select 1 from public.encounters where patient_id = '96430000-0000-4000-8000-000000000002'
    and (status <> 'in_consultation' or completed_at is not null)) then
    raise exception 'encounter_status_changed';
  end if;
  if exists (select 1 from public.encounters where status in ('completed', 'ready_for_billing', 'ordered')) then
    raise exception 'closed_encounter_status_written';
  end if;

  if (select count(*) from public.payments p join public.invoices i on i.id = p.invoice_id
    where i.encounter_id in (select id from public.encounters where patient_id = '96430000-0000-4000-8000-000000000002')
      and p.status = 'approved' and p.amount = 1000) <> 4 then
    raise exception 'payment_rows_missing';
  end if;
  if exists (select 1 from public.invoices
    where encounter_id in (select id from public.encounters where patient_id = '96430000-0000-4000-8000-000000000002')
      and (status <> 'paid' or payment_state <> 'paid')) then
    raise exception 'invoice_not_paid';
  end if;
end;
$assert$;

select 'PASS chart_lifecycle_payment_contract' as result;
rollback;
