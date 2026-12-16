-- Make the edit reason optional in the confirmed-order editor (승욱 decision,
-- 2026-12-16). The editor already allowed an empty reason for a billing-only
-- change; a clinical change (dose, frequency, days, ...) required 3-500 chars.
--
-- Scope: only edits made through public.clair_edit_confirmed_order. Every other
-- caller of the execution mutation (cancel, priority change, direct amend or
-- re-request) still requires a 3-500 char reason. The confirmed editor marks its
-- own transaction in private.confirmed_order_edit_scope; that marker is the gate.
-- An empty reason is stored as NULL in the work tables and as '' in
-- private.order_clinical_edit_revisions (not null column).
begin;
set local lock_timeout = '5s';
set local statement_timeout = '120s';

create function pg_temp.patch_optional_reason(signature text, old text, replacement text)
returns void language plpgsql as $$
declare definition text := pg_get_functiondef(signature::regprocedure);
begin
  if (length(definition) - length(replace(definition, old, ''))) / length(old) <> 1 then
    raise exception 'optional edit reason patch drift: %', signature;
  end if;
  execute replace(definition, old, replacement);
end $$;

-- 1. Confirmed editor: keep the 500 char limit (checked at input), drop the 3 char minimum.
select pg_temp.patch_optional_reason('public.clair_edit_confirmed_order(text,uuid,uuid,jsonb)',
  $old$  if length(btrim(coalesce(p_command->>'reason',''))) not between 3 and 500 then raise exception 'invalid_input'; end if;
$old$,
  $new$  -- Reason is optional (0-500 chars, length checked above).
$new$);
select pg_temp.patch_optional_reason('public.clair_edit_confirmed_order(text,uuid,uuid,jsonb)',
  $old$p_command->>'reason',auth.uid());$old$,
  $new$coalesce(btrim(p_command->>'reason'),''),auth.uid());$new$);

-- 2. Execution mutation: an empty reason is accepted only for an amend or
-- re-request issued by the confirmed editor in this transaction.
select pg_temp.patch_optional_reason('public.clair_mutate_chart_order_execution_origin_base(text,uuid,uuid,text,text,integer,jsonb,text)',
  $old$    or length(v_reason) not between 3 and 500
$old$,
  $new$    or (length(v_reason) not between 3 and 500
      and not (v_reason = '' and v_action in ('amend','re_request')
        and exists(select 1 from private.confirmed_order_edit_scope s
          where s.transaction_id = txid_current() and s.workspace_id = p_workspace_id and s.order_id = p_order_id)))
$new$);
select pg_temp.patch_optional_reason('public.clair_mutate_chart_order_execution_origin_base(text,uuid,uuid,text,text,integer,jsonb,text)',
  $old$    raise exception 'invalid_execution_mutation_input';
  end if;
$old$,
  $new$    raise exception 'invalid_execution_mutation_input';
  end if;
  -- An optional reason left empty is stored as NULL, never as a blank string.
  v_reason := nullif(v_reason, '');
$new$);

-- 3. Task events: amended / re_requested may carry no reason (NULL), never a
-- blank string. Cancel, return, priority change and handoff still need one.
alter table public.order_task_events
  drop constraint order_task_events_reason_v3_check,
  add constraint order_task_events_reason_v4_check
    check (
      (event_type not in ('cancelled','returned','amended','re_requested','priority_changed','handed_off'))
      or (event_type in ('amended','re_requested') and (reason is null or length(btrim(reason)) > 0))
      or length(btrim(coalesce(reason, ''))) > 0
    ) not valid;
alter table public.order_task_events validate constraint order_task_events_reason_v4_check;

commit;
