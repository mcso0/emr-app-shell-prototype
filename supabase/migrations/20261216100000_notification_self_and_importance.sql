-- Notification wording and recipients (12/16, requests #5, #6, #40-6).
-- 1. The person who made a change is never notified about their own change.
-- 2. Completion and unassignment notices are informational: not "important" and
--    not counted on the bell badge. Work that needs action stays important.
-- 3. Overall instructions say "추가" for a first write, "삭제" for a removal and
--    "변경" otherwise, and the source action reads "지시서 보기".
-- Text patches follow 20261103101000: each anchor must match exactly once.
begin;
set local lock_timeout='5s';
set local statement_timeout='120s';

create function pg_temp.patch_notification(signature text,old text,replacement text,expected integer default 1)
returns void language plpgsql as $$
declare body text;
begin
 body:=pg_get_functiondef(signature::regprocedure);
 if (length(body)-length(replace(body,old,'')))/length(old)<>expected then raise exception 'notification patch drift: %',signature; end if;
 execute replace(body,old,replacement);
end $$;

-- Instruction queue events (assignment, re-request, cancel, complete, set claim).
select pg_temp.patch_notification('private.clair_emit_instruction_notifications(public.order_fulfillment_work_items,text,text,uuid[],text)',
 $old$where x is not null and (event_key<>'order_recheck_requested' or x is distinct from auth.uid()) loop$old$,
 $new$where x is not null and x is distinct from auth.uid() loop$new$);
select pg_temp.patch_notification('private.clair_emit_instruction_notifications(public.order_fulfillment_work_items,text,text,uuid[],text)',
 $old$source->>'route',source,true,true,auth.uid()$old$,
 $new$source->>'route',source,
     event_key not in ('assigned_order_completed','order_assignment_cancelled'),
     event_key not in ('assigned_order_completed','order_assignment_cancelled'),auth.uid()$new$);

-- Overall instructions written from the chart.
select pg_temp.patch_notification('private.clair_notify_overall_instructions(text,uuid,uuid,text[])',
 $old$declare row record; event_id text; route text; source jsonb;
begin
$old$,
 $new$declare row record; event_id text; route text; source jsonb; title text;
begin
 -- Compare each scope this apply wrote with that scope's previous revision.
 select case
   when bool_and(cur.deleted) then '총괄 지시사항이 삭제되었습니다'
   when bool_and(not cur.deleted and (prev.revision is null or prev.deleted)) then '총괄 지시사항이 추가되었습니다'
   else '총괄 지시사항이 변경되었습니다' end
 into title
 from private.chart_instruction_revisions cur
 left join private.chart_instruction_revisions prev on prev.workspace_id=cur.workspace_id
  and prev.chart_id=cur.chart_id and prev.scope=cur.scope and prev.revision=cur.revision-1
 where cur.workspace_id=p_workspace_id and cur.chart_id=p_chart_id and cur.apply_id=p_apply_id;
 title:=coalesce(title,'총괄 지시사항이 변경되었습니다');
$new$);
select pg_temp.patch_notification('private.clair_notify_overall_instructions(text,uuid,uuid,text[])',
 $old$and recipient is not null$old$,
 $new$and recipient is not null and recipient is distinct from auth.uid()$new$);
select pg_temp.patch_notification('private.clair_notify_overall_instructions(text,uuid,uuid,text[])',
 $old$'normal','role_active','총괄 지시사항이 변경되었습니다','최신 지시를 확인해 주세요.','수행 전 변경 내용을 확인해 주세요.',
   '지시사항','총괄 지시사항','변경 내용 확인'$old$,
 $new$'normal','role_active',title,left(coalesce(nullif(row.source_snapshot->>'orderDisplayName',''),'오더'),240),'수행 전에 지시서에서 확인해 주세요.',
   '지시사항','총괄 지시사항','지시서 보기'$new$);

commit;
