\set ON_ERROR_STOP on
-- CHART-PR-043 stage 2A: 접수 취소 and 호출 취소 are refused once the visit has
-- a confirmed order or an invoice. Run through
-- scripts/test-chart-lifecycle-local.mjs with synthetic rows only.
begin;
set local statement_timeout = '20s';
set local lock_timeout = '3s';

insert into public.patients(id, workspace_id, patient_no, name, species, sex)
values ('96430000-0000-4000-8000-000000000003', 'workspace-clair-cheongdam',
  'LIFECYCLE-043-C', 'Synthetic lifecycle cancel patient', 'dog', 'unknown');
-- 1 no order/invoice   2 confirmed order   3 billed order   4 invoice only
-- 5 cancelled order + voided invoice   6 unconfirmed order   7 all charts completed
insert into public.encounters(id, workspace_id, patient_id, primary_veterinarian_id,
  encounter_no, reception_type, status, checked_in_at, started_at)
select ('96430000-0000-4000-8000-00000000012' || n)::uuid, 'workspace-clair-cheongdam',
  '96430000-0000-4000-8000-000000000003', '49110000-0000-4000-8000-000000000003',
  'LIFECYCLE-043-C' || n, 'walk_in', 'in_consultation', now(), now()
from generate_series(1, 7) n;
insert into public.waiting_queue_entries(id, workspace_id, encounter_id, queue_type, status, entered_at, called_at, finished_at)
select ('96430000-0000-4000-8000-00000000022' || n)::uuid, 'workspace-clair-cheongdam',
  ('96430000-0000-4000-8000-00000000012' || n)::uuid, 'consultation',
  case when n = 7 then 'done' else 'in_progress' end, now(), now(), case when n = 7 then now() end
from generate_series(1, 7) n;

insert into public.orders(id, workspace_id, encounter_id, order_type, display_name,
  clinical_order_type, execution_mode, status, order_confirmation_status)
values
  ('96430000-0000-4000-8000-000000000322', 'workspace-clair-cheongdam', '96430000-0000-4000-8000-000000000122',
    'treatment', 'Synthetic confirmed order', 'treatment', 'immediate_complete', 'confirmed', 'confirmed'),
  ('96430000-0000-4000-8000-000000000323', 'workspace-clair-cheongdam', '96430000-0000-4000-8000-000000000123',
    'treatment', 'Synthetic billed order', 'treatment', 'immediate_complete', 'completed', 'billed'),
  ('96430000-0000-4000-8000-000000000325', 'workspace-clair-cheongdam', '96430000-0000-4000-8000-000000000125',
    'treatment', 'Synthetic cancelled order', 'treatment', 'immediate_complete', 'confirmed', 'confirmed'),
  ('96430000-0000-4000-8000-000000000326', 'workspace-clair-cheongdam', '96430000-0000-4000-8000-000000000126',
    'treatment', 'Synthetic unconfirmed order', 'treatment', 'immediate_complete', 'confirmed', 'confirmed');
update public.orders set status = 'cancelled', cancellation_reason = 'Synthetic cancellation'
where id = '96430000-0000-4000-8000-000000000325';
-- Inserted as confirmed and moved back: the local plan-order projection trigger
-- cannot compute a draft insert in a database that skipped clinical-master migrations.
update public.orders set status = 'draft', order_confirmation_status = 'pending'
where id = '96430000-0000-4000-8000-000000000326';
insert into public.invoices(id, workspace_id, encounter_id, invoice_no, status, payment_state, voided_at, voided_reason)
values
  ('96430000-0000-4000-8000-000000000424', 'workspace-clair-cheongdam', '96430000-0000-4000-8000-000000000124',
    'LIFECYCLE-043-INV-C4', 'draft', 'none', null, null),
  ('96430000-0000-4000-8000-000000000425', 'workspace-clair-cheongdam', '96430000-0000-4000-8000-000000000125',
    'LIFECYCLE-043-INV-C5', 'voided', 'none', now(), 'Synthetic void reason');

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
  prefix text := '96430000-0000-4000-8000-00000000012';
  result jsonb;
  n integer;
  expected text;
  observed text;
begin
  -- Refused: confirmed order (2), billed order (3), invoice (4). Both actions.
  for n in 2..4 loop
    expected := case when n = 4 then 'encounter_has_invoices' else 'encounter_has_confirmed_orders' end;

    observed := null;
    begin perform public.clair_return_consultation_to_waiting(w, actor, (prefix || n)::uuid);
    exception when others then observed := sqlstate || ':' || sqlerrm; end;
    if observed is distinct from 'P0001:' || expected then
      raise exception 'return_to_waiting_case_%: %', n, coalesce(observed, 'accepted');
    end if;

    observed := null;
    begin perform public.clair_cancel_reception_encounter(w, actor, prefix || n, 'Synthetic cancel reason');
    exception when others then observed := sqlstate || ':' || sqlerrm; end;
    if observed is distinct from 'P0001:' || expected then
      raise exception 'cancel_case_%: %', n, coalesce(observed, 'accepted');
    end if;
  end loop;

  -- Allowed: nothing (1), cancelled order + voided invoice (5).
  for n in 1..5 by 4 loop
    result := public.clair_return_consultation_to_waiting(w, actor, (prefix || n)::uuid);
    if result->'encounter'->>'status' <> 'waiting' or result->'queueEntry'->>'status' <> 'waiting' then
      raise exception 'return_to_waiting_case_% not applied: %', n, result;
    end if;
    result := public.clair_cancel_reception_encounter(w, actor, prefix || n, 'Synthetic cancel reason');
    if result->'encounter'->>'status' <> 'cancelled' or result->'queueEntry'->>'status' <> 'cancelled' then
      raise exception 'cancel_case_% not applied: %', n, result;
    end if;
  end loop;

  -- Allowed: an unconfirmed order does not block (6), straight from the called state.
  result := public.clair_cancel_reception_encounter(w, actor, prefix || 6, 'Synthetic cancel reason');
  if result->'encounter'->>'status' <> 'cancelled' then raise exception 'cancel_case_6 not applied: %', result; end if;

  -- Existing checks stay: a visit whose charts are all completed (7).
  observed := null;
  begin perform public.clair_return_consultation_to_waiting(w, actor, (prefix || 7)::uuid);
  exception when others then observed := sqlstate || ':' || sqlerrm; end;
  if observed is distinct from 'P0001:stale_status' then
    raise exception 'return_to_waiting_case_7: %', coalesce(observed, 'accepted');
  end if;
  observed := null;
  begin perform public.clair_cancel_reception_encounter(w, actor, prefix || 7, 'Synthetic cancel reason');
  exception when others then observed := sqlstate || ':' || sqlerrm; end;
  if observed is distinct from 'P0001:encounter_not_cancelable' then
    raise exception 'cancel_case_7: %', coalesce(observed, 'accepted');
  end if;
end;
$test$;
reset role;

do $assert$
begin
  if (select array_agg(right(id::text, 1) || ':' || status order by id) from public.encounters
    where patient_id = '96430000-0000-4000-8000-000000000003')
    <> array['1:cancelled', '2:in_consultation', '3:in_consultation', '4:in_consultation',
      '5:cancelled', '6:cancelled', '7:in_consultation'] then
    raise exception 'unexpected_encounter_states';
  end if;
  if (select array_agg(right(encounter_id::text, 1) || ':' || status order by encounter_id)
    from public.waiting_queue_entries
    where encounter_id in (select id from public.encounters where patient_id = '96430000-0000-4000-8000-000000000003'))
    <> array['1:cancelled', '2:in_progress', '3:in_progress', '4:in_progress',
      '5:cancelled', '6:cancelled', '7:done'] then
    raise exception 'unexpected_queue_states';
  end if;
  if (select count(*) from public.audit_events where event_type = 'reception.encounter_cancelled'
    and encounter_id in (select id from public.encounters where patient_id = '96430000-0000-4000-8000-000000000003')) <> 3 then
    raise exception 'cancel_audit_count';
  end if;
end;
$assert$;

select 'PASS chart_lifecycle_cancel_contract' as result;
rollback;
