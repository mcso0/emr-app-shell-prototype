\set ON_ERROR_STOP on
-- CHART-PR-043 stage 2B: the completed-chart lock is for the vet-side order
-- writers only. Work on an order of a completed chart goes on:
-- public.clair_save_chart_order_lifecycle (identical on hosted and here; the
-- fulfillment work-item route calls it) still carries the work item's state to
-- the order, and it cannot be used to decide an order's state by itself.
-- Run through scripts/test-chart-lifecycle-local.mjs with synthetic rows only.
begin;
set local statement_timeout = '30s';
set local lock_timeout = '3s';

-- The vet ...0003 and the technician ...0004 share the general role. It holds
-- the treatment queue's permission and chart:update for the vet-side check.
update public.workspace_permission_roles role
set permissions = '{"allowed":["chart:view","chart:update","dispensing:view","dispensing:complete"]}'::jsonb
where role.workspace_id = 'workspace-clair-cheongdam' and role.role_key = 'general';

insert into public.patients(id, workspace_id, patient_no, name, species, sex)
values ('96430000-0000-4000-8000-000000000010', 'workspace-clair-cheongdam',
  'LIFECYCLE-043-U', 'Synthetic lifecycle fulfillment patient', 'dog', 'unknown');
insert into public.encounters(id, workspace_id, patient_id, primary_veterinarian_id, encounter_no,
  reception_type, status, checked_in_at, started_at)
values ('96430000-0000-4000-8000-0000000001e1', 'workspace-clair-cheongdam',
  '96430000-0000-4000-8000-000000000010', '49110000-0000-4000-8000-000000000003',
  'LIFECYCLE-043-U1', 'walk_in', 'in_consultation', now(), now());
insert into public.waiting_queue_entries(id, workspace_id, encounter_id, queue_type, status, entered_at, called_at)
values ('96430000-0000-4000-8000-0000000002c9', 'workspace-clair-cheongdam',
  '96430000-0000-4000-8000-0000000001e1', 'consultation', 'in_progress', now(), now());
insert into public.soap_notes(id, workspace_id, encounter_id, author_user_id, status)
values ('96430000-0000-4000-8000-0000000005e1', 'workspace-clair-cheongdam',
  '96430000-0000-4000-8000-0000000001e1', '49110000-0000-4000-8000-000000000003', 'draft');
-- A confirmed treatment order of the chart, with its task and work item in progress.
select set_config('request.jwt.claim.sub', '49110000-0000-4000-8000-000000000003', true);
insert into public.orders(id, workspace_id, encounter_id, origin_chart_id, order_type, display_name,
  clinical_order_type, execution_mode, destination_module, status, order_confirmation_status)
values ('96430000-0000-4000-8000-0000000003e1', 'workspace-clair-cheongdam', '96430000-0000-4000-8000-0000000001e1',
  '96430000-0000-4000-8000-0000000005e1', 'treatment', 'Synthetic fulfillment order', 'treatment', 'routed', 'treatment',
  'confirmed', 'confirmed');
insert into public.order_tasks(id, workspace_id, encounter_id, order_id, task_role, clinical_order_type,
  destination_module, status, priority, attempt_no, effective_snapshot, created_by_user_id, started_at, started_by_user_id)
values ('96430000-0000-4000-8000-0000000008e1', 'workspace-clair-cheongdam', '96430000-0000-4000-8000-0000000001e1',
  '96430000-0000-4000-8000-0000000003e1', 'execution', 'treatment', 'treatment', 'in_progress', 'normal', 1,
  '{}'::jsonb, '49110000-0000-4000-8000-000000000003', now(), '49110000-0000-4000-8000-000000000004');
insert into public.order_fulfillment_work_items(id, workspace_id, encounter_id, order_id, order_type, queue_type,
  status, requested_by_user_id, task_id, task_attempt_no, clinical_order_type, destination_module,
  started_at, started_by_user_id)
values ('96430000-0000-4000-8000-0000000009e1', 'workspace-clair-cheongdam', '96430000-0000-4000-8000-0000000001e1',
  '96430000-0000-4000-8000-0000000003e1', 'treatment', 'treatment', 'in_progress',
  '49110000-0000-4000-8000-000000000003', '96430000-0000-4000-8000-0000000008e1', 1, 'treatment', 'treatment',
  now(), '49110000-0000-4000-8000-000000000004');
-- The chart is completed.
update public.soap_notes set status = 'signed', signed_at = now() where id = '96430000-0000-4000-8000-0000000005e1';
select private.clair_sync_consultation_chart_progress('workspace-clair-cheongdam',
  '96430000-0000-4000-8000-0000000001e1', '49110000-0000-4000-8000-000000000003');

set local role authenticated;
select set_config('request.jwt.claim.role', 'authenticated', true);
do $test$
declare
  w text := 'workspace-clair-cheongdam';
  vet text := '49110000-0000-4000-8000-000000000003';
  technician text := '49110000-0000-4000-8000-000000000004';
  e uuid := '96430000-0000-4000-8000-0000000001e1';
  c uuid := '96430000-0000-4000-8000-0000000005e1';
  o uuid := '96430000-0000-4000-8000-0000000003e1';
  result jsonb;
  observed text;
  attempt record;
begin
  -- The vet-side writer is locked on the completed chart.
  perform set_config('request.jwt.claim.sub', vet, true);
  observed := null;
  begin perform public.clair_mutate_chart_order_execution_for_chart(w, vet::uuid, c, o, 'cancel', 'Synthetic cancel reason', 0, '{}'::jsonb, 'lifecycle-2b-fulfillment-1');
  exception when others then observed := sqlstate || ':' || sqlerrm; end;
  if observed is distinct from 'P0001:signed_chart_read_only' then raise exception 'vet_side_mutate: %', coalesce(observed, 'accepted'); end if;

  -- The technician's work goes on: the work item is in progress, and the order follows it.
  perform set_config('request.jwt.claim.sub', technician, true);
  result := public.clair_save_chart_order_lifecycle(w, technician::uuid, e, o, 'in_progress');
  if result#>>'{0,status}' <> 'in_progress' then raise exception 'lifecycle_in_progress: %', result; end if;

  -- The function only carries the work item's state: any other state is refused,
  -- so it is not a way around the lock.
  for attempt in select * from (values ('cancelled', 'Synthetic cancel reason'), ('completed', null), ('re_requested', null)) v(status, reason)
  loop
    observed := null;
    begin perform public.clair_save_chart_order_lifecycle(w, technician::uuid, e, o, attempt.status, attempt.reason);
    exception when others then observed := sqlstate || ':' || sqlerrm; end;
    if observed is distinct from 'P0001:lifecycle_transition_requires_fulfillment' then
      raise exception 'lifecycle_%_without_fulfillment: %', attempt.status, coalesce(observed, 'accepted');
    end if;
  end loop;
end;
$test$;
reset role;

-- The technician finishes the work. On hosted the fulfillment instruction
-- function writes these rows; the fixture writes them the same way, with the
-- completion scope that the task's completion guard asks for.
select set_config('request.jwt.claim.sub', '49110000-0000-4000-8000-000000000004', true);
insert into private.fulfillment_instruction_completion_scope(transaction_id, workspace_id, work_item_id, task_id, actor_id, command_id)
values (txid_current(), 'workspace-clair-cheongdam', '96430000-0000-4000-8000-0000000009e1',
  '96430000-0000-4000-8000-0000000008e1', '49110000-0000-4000-8000-000000000004', '96430000-0000-4000-8000-000000000ae1');
update public.order_tasks set status = 'complete', completed_at = now() where id = '96430000-0000-4000-8000-0000000008e1';
update public.order_fulfillment_work_items set status = 'completed', completed_at = now(), row_revision = row_revision + 1
where id = '96430000-0000-4000-8000-0000000009e1';

set local role authenticated;
select set_config('request.jwt.claim.sub', '49110000-0000-4000-8000-000000000004', true);
do $test$
declare
  result jsonb;
begin
  result := public.clair_save_chart_order_lifecycle('workspace-clair-cheongdam', '49110000-0000-4000-8000-000000000004',
    '96430000-0000-4000-8000-0000000001e1', '96430000-0000-4000-8000-0000000003e1', 'completed');
  if result#>>'{0,status}' <> 'completed' then raise exception 'lifecycle_completed: %', result; end if;
end;
$test$;
reset role;

do $assert$
begin
  if (select status || ':' || work_status from public.orders where id = '96430000-0000-4000-8000-0000000003e1') <> 'completed:completed' then
    raise exception 'order_not_completed';
  end if;
  -- The work changed neither the chart nor the projection.
  if (select status from public.soap_notes where id = '96430000-0000-4000-8000-0000000005e1') <> 'signed' then
    raise exception 'chart_status_changed';
  end if;
  if (select status from public.waiting_queue_entries where encounter_id = '96430000-0000-4000-8000-0000000001e1'
    and queue_type = 'consultation') <> 'done' then
    raise exception 'projection_changed';
  end if;
  -- The lifecycle function this contract relies on is the hosted definition.
  if md5(pg_get_functiondef('public.clair_save_chart_order_lifecycle(text,uuid,uuid,uuid,text,text)'::regprocedure)) <> '07c2b42e622ddf7de21c499187126c42'
    or md5(pg_get_functiondef('public.clair_save_chart_order_lifecycle_internal(text,uuid,uuid,uuid,text,text)'::regprocedure)) <> '8575743a561c79bcd7f1ce5f1ef90744' then
    raise exception 'lifecycle_function_differs_from_hosted';
  end if;
end;
$assert$;

select 'PASS chart_lifecycle_2b_fulfillment_contract' as result;
rollback;
