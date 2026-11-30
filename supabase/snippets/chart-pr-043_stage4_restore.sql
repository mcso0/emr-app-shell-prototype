-- CHART-PR-043 stage 4 restore script. NOT a migration and not applied by default.
--
-- It undoes supabase/migrations/*_chart_completion_cleanup.sql: it puts back
-- the three dropped functions with the definitions, comments and grants they
-- had after stage 2A (text from pg_get_functiondef on the rehearsal database;
-- each md5 equals the hosted value recorded before stage 2A).
--
-- Run it as the migration role in one transaction. To undo stage 2A as well,
-- run this script first: the stage 2A restore script grants
-- public.clair_complete_chart back to `authenticated` and needs the function.
--
-- Grants, as read on hosted on 2026-11-30 (EXECUTE; no PUBLIC, anon or
-- service_role on any of the three):
--   - public.clair_get_chart_completion: authenticated and the owner `postgres`.
--   - public.clair_complete_chart_encounter_base: owner only.
--   - public.clair_complete_chart: owner only.
-- The rehearsal database also grants anon and service_role; this script does not.

begin;

-- public.clair_get_chart_completion(p_workspace_id text, p_encounter_id uuid)
-- md5 after stage 2A: cb87affc597771c34c55cb32905dbaf0
CREATE OR REPLACE FUNCTION public.clair_get_chart_completion(p_workspace_id text, p_encounter_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private', 'extensions'
AS $function$
declare
  v_completion_row jsonb;
begin
  if not private.clair_is_active_workspace_member(p_workspace_id) then
    raise exception 'workspace_membership_missing';
  end if;

  select jsonb_build_object(
    'encounterId', e.id::text,
    'workspaceId', e.workspace_id,
    'status', e.status,
    'chartCompletedAt', e.chart_completed_at,
    'chartCompletedByUserId', e.chart_completed_by_user_id::text,
    'updatedAt', e.updated_at
  )
    into v_completion_row
  from public.encounters e
  where e.workspace_id = p_workspace_id
    and e.id = p_encounter_id
    and e.status <> 'cancelled';

  if v_completion_row is null then
    raise exception 'encounter_unavailable';
  end if;

  return v_completion_row;
end;
$function$;

comment on function public.clair_get_chart_completion(text, uuid) is
  'DEN-70 local-first route-owned chart completion reader scoped by active workspace membership and encounter workspace.';

-- public.clair_complete_chart_encounter_base(p_workspace_id text, p_actor_user_id text, p_encounter_id uuid)
-- md5 after stage 2A: 841fc3bccec76d404e9ce0a74e9a2f52
CREATE OR REPLACE FUNCTION public.clair_complete_chart_encounter_base(p_workspace_id text, p_actor_user_id text, p_encounter_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private', 'extensions'
AS $function$
declare
  v_actor_user_id uuid := nullif(p_actor_user_id, '')::uuid;
  v_now timestamptz := now();
  v_completion_row jsonb;
begin
  if not private.clair_is_active_workspace_member(p_workspace_id) then
    raise exception 'workspace_membership_missing';
  end if;

  if not exists (
    select 1
    from public.encounters e
    where e.workspace_id = p_workspace_id
      and e.id = p_encounter_id
      and e.status <> 'cancelled'
    for update
  ) then
    raise exception 'encounter_unavailable';
  end if;

  if not exists (
    select 1
    from public.encounters e
    where e.workspace_id = p_workspace_id
      and e.id = p_encounter_id
      and e.status in ('in_consultation', 'ordered', 'ready_for_billing', 'completed')
  ) then
    raise exception 'stale_status';
  end if;

  update public.encounters
  set
    status = case
      when status in ('in_consultation', 'ordered') then 'ready_for_billing'
      else status
    end,
    chart_completed_at = coalesce(chart_completed_at, v_now),
    chart_completed_by_user_id = coalesce(chart_completed_by_user_id, v_actor_user_id),
    updated_at = v_now
  where workspace_id = p_workspace_id
    and id = p_encounter_id
    and status <> 'cancelled';

  update public.soap_notes
  set
    status = case when status in ('draft', 'autosaved') then 'signed' else status end,
    signed_at = case when status in ('draft', 'autosaved') then coalesce(signed_at, v_now) else signed_at end,
    updated_at = v_now
  where workspace_id = p_workspace_id
    and encounter_id = p_encounter_id
    and status in ('draft', 'autosaved');

  update public.waiting_queue_entries
  set
    status = 'done',
    finished_at = coalesce(finished_at, v_now)
  where workspace_id = p_workspace_id
    and encounter_id = p_encounter_id
    and queue_type = 'consultation'
    and status = 'in_progress';

  insert into public.waiting_queue_entries (
    workspace_id,
    encounter_id,
    queue_type,
    status,
    priority,
    entered_at
  )
  values (
    p_workspace_id,
    p_encounter_id,
    'billing',
    'waiting',
    'normal',
    v_now
  )
  on conflict (encounter_id, queue_type) do update
  set
    status = case when public.waiting_queue_entries.status = 'cancelled' then 'waiting' else public.waiting_queue_entries.status end,
    entered_at = coalesce(public.waiting_queue_entries.entered_at, excluded.entered_at);

  select public.clair_get_chart_completion(p_workspace_id, p_encounter_id)
    into v_completion_row;

  return v_completion_row;
end;
$function$;

comment on function public.clair_complete_chart_encounter_base(text, text, uuid) is
  'Chart completion writer guarded so waiting/called encounters cannot move directly to ready_for_billing.';

-- public.clair_complete_chart(p_workspace_id text, p_actor_user_id text, p_encounter_id uuid)
-- md5 after stage 2A: 93488da273f10c9ef01208185deb0ad0
CREATE OR REPLACE FUNCTION public.clair_complete_chart(p_workspace_id text, p_actor_user_id text, p_encounter_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_result jsonb; v_membership_id uuid; v_event jsonb; v_status text;
begin
  if auth.uid() is null or p_actor_user_id is distinct from auth.uid()::text then
    raise exception 'actor_mismatch' using errcode = '42501'; end if;
  if not private.clair_is_active_workspace_member(p_workspace_id)
    or not private.clair_current_user_has_workspace_permission(p_workspace_id, 'chart:update') then
    raise exception 'permission_missing' using errcode = '42501'; end if;
  select status into v_status from public.encounters where workspace_id = p_workspace_id
    and id = p_encounter_id for update;
  if v_status in ('ready_for_billing', 'completed') then
    return public.clair_get_chart_completion(p_workspace_id, p_encounter_id);
  end if;
  perform private.clair_require_chart_encounter(p_workspace_id, p_encounter_id, p_actor_user_id);
  if exists(select 1 from public.soap_notes where workspace_id = p_workspace_id
    and encounter_id = p_encounter_id and status in ('draft', 'autosaved')) then
    raise exception 'unfinished_charts';
  end if;
  v_result := public.clair_complete_chart_encounter_base(p_workspace_id, p_actor_user_id, p_encounter_id);
  select id into v_membership_id from public.user_memberships where workspace_id = p_workspace_id
    and user_id = auth.uid() and status = 'active' order by created_at limit 1;
  v_event := public.clair_append_audit_event(
    p_id => 'encounter-complete-' || extensions.gen_random_uuid()::text,
    p_workspace_id => p_workspace_id, p_actor_user_id => auth.uid(),
    p_actor_membership_id => v_membership_id, p_event_type => 'chart.completed',
    p_target_type => 'encounter', p_target_id => p_encounter_id::text, p_encounter_id => p_encounter_id,
    p_after_snapshot => v_result,
    p_metadata => pg_catalog.jsonb_build_object('source', 'encounter-multi-chart-database-transaction'),
    p_occurred_at => pg_catalog.clock_timestamp()
  );
  return v_result || pg_catalog.jsonb_build_object('auditHandledBy', 'database_transaction',
    'auditRecorded', true, 'auditEventId', v_event->>'id');
end;
$function$;

revoke all on function public.clair_get_chart_completion(text, uuid)
  from public, anon, service_role;
grant execute on function public.clair_get_chart_completion(text, uuid)
  to authenticated;

revoke all on function public.clair_complete_chart_encounter_base(text, text, uuid)
  from public, anon, authenticated, service_role;

revoke all on function public.clair_complete_chart(text, text, uuid)
  from public, anon, authenticated, service_role;

commit;
