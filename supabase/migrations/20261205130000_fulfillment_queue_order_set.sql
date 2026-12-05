-- CLINICAL-FULFILLMENT-PR-013: work screens show the children of one order set
-- as one unit of work. The queue read is the only path that can see the parent
-- set order, so it returns the parent's id and chart name and the child's chart
-- position with each row. Function only. No row is rewritten.
begin;
set local lock_timeout='5s';
set local statement_timeout='120s';

do $patch$
declare
  signature constant text := 'public.clair_list_fulfillment_work_items_v2(text,text,uuid,uuid,text,date,uuid,uuid)';
  d text := pg_get_functiondef(signature::regprocedure);
  old text;
  new text;
begin
  if strpos(d, '''orderSetOrderId''') > 0 then return; end if;

  old := $old$    'encounterId', item.encounter_id, 'orderId', item.order_id,$old$;
  new := $new$    'encounterId', item.encounter_id, 'orderId', item.order_id,
    'orderSortOrder', origin_order.sort_order,
    'orderSetOrderId', order_set.id, 'orderSetName', order_set.display_name,$new$;
  if (length(d) - length(replace(d, old, ''))) / length(old) <> 1 then
    raise exception 'order_set_projection_anchor_mismatch';
  end if;
  d := replace(d, old, new);

  -- Same workspace and encounter as the child: a parent id alone never crosses scope.
  old := $old$  left join public.soap_notes origin_chart$old$;
  new := $new$  left join public.orders order_set
    on order_set.workspace_id = origin_order.workspace_id
   and order_set.encounter_id = origin_order.encounter_id
   and order_set.id = origin_order.parent_chart_order_line_id
   and order_set.row_type = 'set'
  left join public.soap_notes origin_chart$new$;
  if (length(d) - length(replace(d, old, ''))) / length(old) <> 1 then
    raise exception 'order_set_join_anchor_mismatch';
  end if;
  execute replace(d, old, new);
end $patch$;

comment on function public.clair_list_fulfillment_work_items_v2(
  text,text,uuid,uuid,text,date,uuid,uuid
) is
  'Permission-checked fulfillment read with optional Asia/Seoul dueAt-first operating day, patient, and exact work item filters. Complete result and unchanged source snapshot, with the parent order set id and name and the chart sort order of each row; no implicit history cutoff or row limit.';

commit;
