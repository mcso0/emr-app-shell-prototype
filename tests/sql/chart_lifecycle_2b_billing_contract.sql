\set ON_ERROR_STOP on
-- CHART-PR-043 stage 2B: an order written in a completed chart is not offered
-- for a billing request and a request naming it is refused; it is requestable
-- again after a reopen. Orders of an in-progress sibling chart, and orders with
-- no origin chart, are unaffected.
-- Run through scripts/test-chart-lifecycle-local.mjs with synthetic rows only.
begin;
set local statement_timeout = '30s';
set local lock_timeout = '3s';

update public.workspace_permission_roles role
set permissions = '{"allowed":["chart:view","chart:update","billing:view","billing:issue"]}'::jsonb
where role.workspace_id = 'workspace-clair-cheongdam' and role.role_key = 'general';

insert into public.patients(id, workspace_id, patient_no, name, species, sex)
values ('96430000-0000-4000-8000-00000000000c', 'workspace-clair-cheongdam',
  'LIFECYCLE-043-G', 'Synthetic lifecycle billing patient', 'dog', 'unknown');
insert into public.encounters(id, workspace_id, patient_id, primary_veterinarian_id, encounter_no,
  reception_type, status, checked_in_at, started_at)
values ('96430000-0000-4000-8000-0000000001a1', 'workspace-clair-cheongdam',
  '96430000-0000-4000-8000-00000000000c', '49110000-0000-4000-8000-000000000003',
  'LIFECYCLE-043-G1', 'walk_in', 'in_consultation', now(), now());
insert into public.waiting_queue_entries(id, workspace_id, encounter_id, queue_type, status, entered_at, called_at)
values ('96430000-0000-4000-8000-0000000002e1', 'workspace-clair-cheongdam',
  '96430000-0000-4000-8000-0000000001a1', 'consultation', 'in_progress', now(), now());
-- Order 3 has no origin chart: it is written before the visit has a chart
-- (the origin guard refuses a chartless order once a chart exists).
insert into public.orders(id, workspace_id, encounter_id, order_type, display_name,
  clinical_order_type, execution_mode, status, order_confirmation_status, billing_candidate_status,
  billing_candidate_id, unit_price_snapshot)
values ('96430000-0000-4000-8000-0000000003a3', 'workspace-clair-cheongdam', '96430000-0000-4000-8000-0000000001a1',
  'treatment', 'Synthetic billing order 3', 'treatment', 'immediate_complete', 'confirmed', 'confirmed',
  'candidate_created', 'lifecycle-2b-candidate-3', 1000);
-- Charts a and b, both in progress.
insert into public.soap_notes(id, workspace_id, encounter_id, author_user_id, status)
values
  ('96430000-0000-4000-8000-0000000005a1', 'workspace-clair-cheongdam', '96430000-0000-4000-8000-0000000001a1',
    '49110000-0000-4000-8000-000000000003', 'draft'),
  ('96430000-0000-4000-8000-0000000005a2', 'workspace-clair-cheongdam', '96430000-0000-4000-8000-0000000001a1',
    '49110000-0000-4000-8000-000000000003', 'draft');
-- Confirmed orders with a billing candidate each: 1 of chart a, 2 of chart b
-- (its work is not finished). The origin guard reads the caller.
select set_config('request.jwt.claim.sub', '49110000-0000-4000-8000-000000000003', true);
insert into public.orders(id, workspace_id, encounter_id, origin_chart_id, order_type, display_name,
  clinical_order_type, execution_mode, destination_module, status, order_confirmation_status,
  billing_candidate_status, billing_candidate_id, unit_price_snapshot)
select ('96430000-0000-4000-8000-0000000003a' || n)::uuid, 'workspace-clair-cheongdam',
  '96430000-0000-4000-8000-0000000001a1', ('96430000-0000-4000-8000-0000000005a' || n)::uuid,
  'treatment', 'Synthetic billing order ' || n, 'treatment',
  case when n = 2 then 'routed' else 'immediate_complete' end, case when n = 2 then 'treatment' end,
  'confirmed', 'confirmed', 'candidate_created', 'lifecycle-2b-candidate-' || n, 1000
from generate_series(1, 2) n;
insert into public.order_confirmation_commands(id, workspace_id, encounter_id, actor_user_id, idempotency_key,
  request_sha256, expected_draft_etag, selected_root_order_ids, status, result, completed_at)
values ('96430000-0000-4000-8000-0000000007a1', 'workspace-clair-cheongdam', '96430000-0000-4000-8000-0000000001a1',
  '49110000-0000-4000-8000-000000000003', 'lifecycle-2b-billing-confirmation', repeat('a', 64),
  '"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"',
  array['96430000-0000-4000-8000-0000000003a1'::uuid, '96430000-0000-4000-8000-0000000003a2'::uuid,
    '96430000-0000-4000-8000-0000000003a3'::uuid], 'completed', '{}'::jsonb, now());
insert into public.order_tasks(id, workspace_id, encounter_id, order_id, task_role, clinical_order_type,
  destination_module, status, priority, attempt_no, effective_snapshot, created_by_user_id,
  started_at, started_by_user_id, completed_at)
select ('96430000-0000-4000-8000-0000000008a' || n)::uuid, 'workspace-clair-cheongdam',
  '96430000-0000-4000-8000-0000000001a1', ('96430000-0000-4000-8000-0000000003a' || n)::uuid,
  'execution', 'treatment', case when n = 2 then 'treatment' end,
  case when n = 2 then 'pending' else 'complete' end, 'normal', 1,
  '{}'::jsonb, '49110000-0000-4000-8000-000000000003',
  case when n <> 2 then now() end, case when n <> 2 then '49110000-0000-4000-8000-000000000003'::uuid end,
  case when n <> 2 then now() end
from generate_series(1, 3) n;
insert into public.order_billing_candidates(id, workspace_id, encounter_id, order_id, task_id, task_attempt_no,
  status, billing_name_snapshot, quantity, unit_price, amount, currency, source_snapshot, created_by_user_id,
  confirmation_command_id, price_basis_snapshot, billing_unit_snapshot, tax_class_snapshot, created_at)
select 'lifecycle-2b-candidate-' || n, 'workspace-clair-cheongdam', '96430000-0000-4000-8000-0000000001a1',
  ('96430000-0000-4000-8000-0000000003a' || n)::uuid, ('96430000-0000-4000-8000-0000000008a' || n)::uuid, 1,
  'candidate_created', 'Synthetic billing order ' || n, 1, 1000, 1000, 'KRW', '{"fixture":"chart-lifecycle-2b"}'::jsonb,
  '49110000-0000-4000-8000-000000000003', '96430000-0000-4000-8000-0000000007a1',
  'per_order', 'order', 'non_taxable', now() + n * interval '1 millisecond'
from generate_series(1, 3) n;

set local role authenticated;
select set_config('request.jwt.claim.role', 'authenticated', true);
do $test$
declare
  w text := 'workspace-clair-cheongdam';
  actor text := '49110000-0000-4000-8000-000000000003';
  e uuid := '96430000-0000-4000-8000-0000000001a1';
  chart_a uuid := '96430000-0000-4000-8000-0000000005a1';
  chart_b uuid := '96430000-0000-4000-8000-0000000005a2';
  order_a uuid := '96430000-0000-4000-8000-0000000003a1';
  order_b uuid := '96430000-0000-4000-8000-0000000003a2';
  order_n uuid := '96430000-0000-4000-8000-0000000003a3';
  summary jsonb; stale jsonb; chart jsonb; result jsonb;
  observed text;

  -- requestable ids | requestable count | requestable total | unfinished ids
  digest text := $q$
    select concat_ws(' | ',
      (select coalesce(string_agg(right(id, 1), ',' order by id), '') from jsonb_array_elements_text($1->'requestableOrderIds') id),
      $1->'orderCounts'->>'requestable',
      ($1->'amounts'->>'requestableTotal')::numeric::integer::text,
      (select coalesce(string_agg(right(item->>'orderId', 1), ',' order by item->>'orderId'), '') from jsonb_array_elements($1->'unfinishedOrders') item))
  $q$;
  seen text;
begin
  -- Every chart in progress: all three orders are requestable.
  summary := public.clair_get_chart_order_billing_summary(w, e);
  execute digest into seen using summary;
  if seen <> '1,2,3 | 3 | 3000 | 2' then raise exception 'summary_all_in_progress: %', seen; end if;
  stale := summary;

  -- Chart b is completed: its order leaves all four requestable fields.
  select value into chart from jsonb_array_elements(public.clair_list_encounter_charts(w, e)) value where value->>'id' = chart_b::text;
  perform public.clair_sign_encounter_chart(w, actor, e, chart_b, (chart->>'updatedAt')::timestamptz);
  summary := public.clair_get_chart_order_billing_summary(w, e);
  execute digest into seen using summary;
  if seen <> '1,3 | 2 | 2000 | ' then raise exception 'summary_chart_b_completed: %', seen; end if;
  if summary->>'etag' = stale->>'etag' then raise exception 'etag_unchanged_by_completion'; end if;
  -- The other fields still count the order.
  if summary->'orderCounts'->>'confirmed' <> '3' or (summary->'amounts'->>'confirmed')::numeric <> 3000 then
    raise exception 'summary_confirmed_fields_changed: %', summary;
  end if;

  -- A request naming the completed chart's order is refused, alone or with others.
  observed := null;
  begin perform public.clair_request_selected_chart_order_billing(w, actor::uuid, e, summary->>'etag', 'lifecycle-2b-request-1', array[order_b], true);
  exception when others then observed := sqlstate || ':' || sqlerrm; end;
  if observed is distinct from 'P0001:billing_selection_unavailable' then raise exception 'request_completed_chart_order: %', coalesce(observed, 'accepted'); end if;
  observed := null;
  begin perform public.clair_request_selected_chart_order_billing(w, actor::uuid, e, summary->>'etag', 'lifecycle-2b-request-2', array[order_a, order_b], true);
  exception when others then observed := sqlstate || ':' || sqlerrm; end;
  if observed is distinct from 'P0001:billing_selection_unavailable' then raise exception 'request_mixed_selection: %', coalesce(observed, 'accepted'); end if;
  -- A summary read before the completion is stale.
  observed := null;
  begin perform public.clair_request_selected_chart_order_billing(w, actor::uuid, e, stale->>'etag', 'lifecycle-2b-request-3', array[order_b], true);
  exception when others then observed := sqlstate || ':' || sqlerrm; end;
  if observed is distinct from 'P0001:revision_conflict' then raise exception 'request_stale_etag: %', coalesce(observed, 'accepted'); end if;

  -- Reopened: the order is requestable again, and the request is accepted.
  select value into chart from jsonb_array_elements(public.clair_list_encounter_charts(w, e)) value where value->>'id' = chart_b::text;
  perform public.clair_reopen_encounter_chart(w, actor, e, chart_b, 'Synthetic reopen to bill', (chart->>'updatedAt')::timestamptz);
  summary := public.clair_get_chart_order_billing_summary(w, e);
  execute digest into seen using summary;
  if seen <> '1,2,3 | 3 | 3000 | 2' then raise exception 'summary_after_reopen: %', seen; end if;
  result := public.clair_request_selected_chart_order_billing(w, actor::uuid, e, summary->>'etag', 'lifecycle-2b-request-4', array[order_b], true);
  execute digest into seen using result;
  if seen <> '1,3 | 2 | 2000 | ' or result->>'invoiceId' is null then raise exception 'request_after_reopen: % %', seen, result->>'invoiceId'; end if;

  -- Chart b is completed again; the in-progress sibling chart's order stays requestable.
  select value into chart from jsonb_array_elements(public.clair_list_encounter_charts(w, e)) value where value->>'id' = chart_b::text;
  perform public.clair_sign_encounter_chart(w, actor, e, chart_b, (chart->>'updatedAt')::timestamptz);
  summary := public.clair_get_chart_order_billing_summary(w, e);
  execute digest into seen using summary;
  if seen <> '1,3 | 2 | 2000 | ' then raise exception 'summary_sibling_in_progress: %', seen; end if;
  result := public.clair_request_selected_chart_order_billing(w, actor::uuid, e, summary->>'etag', 'lifecycle-2b-request-5', array[order_a], false);
  execute digest into seen using result;
  if seen <> '3 | 1 | 1000 | ' then raise exception 'request_sibling_order: %', seen; end if;

  -- Every chart completed: the order with no origin chart is still requestable.
  select value into chart from jsonb_array_elements(public.clair_list_encounter_charts(w, e)) value where value->>'id' = chart_a::text;
  perform public.clair_sign_encounter_chart(w, actor, e, chart_a, (chart->>'updatedAt')::timestamptz);
  summary := public.clair_get_chart_order_billing_summary(w, e);
  execute digest into seen using summary;
  if seen <> '3 | 1 | 1000 | ' then raise exception 'summary_all_completed: %', seen; end if;
  result := public.clair_request_selected_chart_order_billing(w, actor::uuid, e, summary->>'etag', 'lifecycle-2b-request-6', array[order_n], false);
  execute digest into seen using result;
  if seen <> ' | 0 | 0 | ' then raise exception 'request_chartless_order: %', seen; end if;
end;
$test$;
reset role;

do $assert$
begin
  if (select array_agg(right(id::text, 1) || ':' || order_confirmation_status || ':' || (invoice_line_id is not null) order by id)
    from public.orders where encounter_id = '96430000-0000-4000-8000-0000000001a1')
    <> array['1:billed:true', '2:billed:true', '3:billed:true'] then
    raise exception 'orders_not_billed';
  end if;
  if (select count(distinct l.invoice_id) || ':' || count(*) from public.invoice_lines l
    join public.orders o on o.id = l.order_id where o.encounter_id = '96430000-0000-4000-8000-0000000001a1') <> '1:3' then
    raise exception 'invoice_lines_wrong';
  end if;
  -- A billing request changed neither the charts nor the encounter.
  if (select status from public.encounters where id = '96430000-0000-4000-8000-0000000001a1') <> 'in_consultation' then
    raise exception 'encounter_status_changed';
  end if;
  if exists (select 1 from public.soap_notes where encounter_id = '96430000-0000-4000-8000-0000000001a1' and status <> 'signed') then
    raise exception 'chart_status_changed';
  end if;
end;
$assert$;

select 'PASS chart_lifecycle_2b_billing_contract' as result;
rollback;
