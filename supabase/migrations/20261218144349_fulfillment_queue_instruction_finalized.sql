-- Dispensing and treatment sets finish in two steps: every item, then the task
-- itself. The queue read returns whether the instruction task is finalized so a
-- queue card can show a set whose items are all done but whose task is still
-- open as in progress. Function only. No row is rewritten.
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
  if strpos(d, '''instructionFinalized''') > 0 then return; end if;

  old := $old$    'orderSetOrderId', order_set.id, 'orderSetName', order_set.display_name,$old$;
  new := $new$    'orderSetOrderId', order_set.id, 'orderSetName', order_set.display_name,
    'instructionFinalized', instruction_state.finalized,$new$;
  if (length(d) - length(replace(d, old, ''))) / length(old) <> 1 then
    raise exception 'instruction_finalized_projection_anchor_mismatch';
  end if;
  d := replace(d, old, new);

  -- Same workspace and queue as the row; null when the instruction was never opened.
  old := $old$  left join lateral private.clair_active_work_hold(item.workspace_id,item.task_id,item.queue_type) hold$old$;
  new := $new$  left join private.fulfillment_instruction_state instruction_state
    on instruction_state.workspace_id = item.workspace_id
   and instruction_state.root_task_id = coalesce(task.parent_task_id, task.id)
   and instruction_state.queue_type = item.queue_type
  left join lateral private.clair_active_work_hold(item.workspace_id,item.task_id,item.queue_type) hold$new$;
  if (length(d) - length(replace(d, old, ''))) / length(old) <> 1 then
    raise exception 'instruction_finalized_join_anchor_mismatch';
  end if;
  execute replace(d, old, new);
end $patch$;

comment on function public.clair_list_fulfillment_work_items_v2(
  text,text,uuid,uuid,text,date,uuid,uuid
) is
  'Permission-checked fulfillment read with optional Asia/Seoul dueAt-first operating day, patient, and exact work item filters. Complete result and unchanged source snapshot, with the parent order set id and name, the chart sort order of each row, and whether its dispensing or treatment instruction task is finalized; no implicit history cutoff or row limit.';

commit;
