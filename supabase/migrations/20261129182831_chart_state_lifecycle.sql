-- CHART-PR-043 stage 2A: chart state drives the consultation projection.
--
-- An encounter has no completion: once called it stays `in_consultation`.
-- The consultation queue entry and encounters.chart_completed_at become a
-- projection of chart state, so the existing readers (chart queue, Home,
-- reception queue, vital write) follow chart state without edits.
--
-- 1. private.clair_sync_consultation_chart_progress keeps that projection.
-- 2. Chart sign / create / first-chart call it.
-- 3. Paying an invoice no longer changes the encounter; the last payment of a
--    visit finishes its billing handoff entry.
-- 4. 접수 취소 and 호출 취소 need no confirmed order and no invoice.
-- 5. Home snapshot: presence is bounded to today's visits and each encounter
--    reports chart_completed_at and the authors of its in-progress charts.
-- 6. Staff status is 진료중 only while the consultation entry is in progress.
-- 7. A called visit whose charts are all completed is no chart copy target,
--    and its 접수 정보 cannot be edited.
-- 8. The reception day calendar reports chartCompletedAt for each encounter.
-- 9. The encounter-level completion RPC is closed to app roles.
-- 10. The logged data transition that normalizes the existing closed
--     encounters is defined here and run by the next migration,
--     *_chart_state_lifecycle_transition.sql, so every function can be verified
--     before any row changes. Until it runs, closed visits stay closed.
--
-- Every replaced body is the hosted definition of 2026-11-30 plus the marked
-- change. Restore script: supabase/snippets/chart-pr-043_stage2a_restore.sql.

-- ---------------------------------------------------------------------------
-- 1. Projection helper
-- ---------------------------------------------------------------------------

create function private.clair_sync_consultation_chart_progress(
  p_workspace_id text,
  p_encounter_id uuid,
  p_actor_user_id uuid default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_encounter public.encounters%rowtype;
  v_queue public.waiting_queue_entries%rowtype;
  v_chart_count integer;
  v_open_chart_count integer;
  v_now timestamptz := pg_catalog.clock_timestamp();
begin
  select e.*
    into v_encounter
  from public.encounters e
  where e.workspace_id = p_workspace_id
    and e.id = p_encounter_id
  for update;

  -- A visit that is not called has no chart progress to project.
  if v_encounter.id is null or v_encounter.status in ('waiting', 'cancelled') then
    return;
  end if;

  select
    pg_catalog.count(*),
    pg_catalog.count(*) filter (where s.status in ('draft', 'autosaved'))
    into v_chart_count, v_open_chart_count
  from public.soap_notes s
  where s.workspace_id = p_workspace_id
    and s.encounter_id = p_encounter_id
    and s.status <> 'voided';

  if v_chart_count = 0 then
    return;
  end if;

  select q.*
    into v_queue
  from public.waiting_queue_entries q
  where q.workspace_id = p_workspace_id
    and q.encounter_id = p_encounter_id
    and q.queue_type = 'consultation'
    and q.status <> 'cancelled'
  for update;

  if v_open_chart_count = 0 then
    -- Every chart is completed: the visit is finished for the readers.
    if v_queue.status in ('in_progress', 'called') then
      update public.waiting_queue_entries q
      set
        status = 'done',
        finished_at = coalesce(q.finished_at, v_now)
      where q.id = v_queue.id;
    end if;

    if v_encounter.chart_completed_at is null then
      update public.encounters e
      set
        chart_completed_at = v_now,
        chart_completed_by_user_id = p_actor_user_id,
        updated_at = v_now
      where e.workspace_id = p_workspace_id
        and e.id = p_encounter_id;
    end if;
  elsif v_encounter.status in ('in_consultation', 'ordered') then
    -- A chart is in progress on a called visit: the visit is open again.
    if v_queue.status = 'done' then
      update public.waiting_queue_entries q
      set
        status = 'in_progress',
        finished_at = null
      where q.id = v_queue.id;
    end if;

    if v_encounter.chart_completed_at is not null
       or v_encounter.chart_completed_by_user_id is not null then
      update public.encounters e
      set
        chart_completed_at = null,
        chart_completed_by_user_id = null,
        updated_at = v_now
      where e.workspace_id = p_workspace_id
        and e.id = p_encounter_id;
    end if;
  end if;
end;
$$;

revoke all on function private.clair_sync_consultation_chart_progress(text, uuid, uuid)
  from public, anon, authenticated, service_role;

comment on function private.clair_sync_consultation_chart_progress(text, uuid, uuid) is
  'Projects chart state onto the consultation queue entry and encounters.chart_completed_at.';

-- ---------------------------------------------------------------------------
-- 2. Chart sign / create / first chart call the helper
-- ---------------------------------------------------------------------------

create or replace function public.clair_sign_encounter_chart(
  p_workspace_id text,
  p_actor_user_id text,
  p_encounter_id uuid,
  p_chart_id uuid,
  p_expected_updated_at timestamp with time zone,
  p_request_id text default null::text
)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare v_note public.soap_notes; v_audit jsonb;
begin
  perform private.clair_require_chart_encounter(p_workspace_id, p_encounter_id, p_actor_user_id);
  select * into v_note from public.soap_notes where workspace_id = p_workspace_id
    and encounter_id = p_encounter_id and id = p_chart_id and status <> 'voided' for update;
  if not found then raise exception 'chart_unavailable'; end if;
  if v_note.status in ('signed', 'amended') then
    -- CHART-PR-043: a replay also repairs the projection.
    perform private.clair_sync_consultation_chart_progress(p_workspace_id, p_encounter_id, auth.uid());
    return private.clair_chart_note_json(v_note) || pg_catalog.jsonb_build_object('idempotentReplay',true);
  end if;
  if p_expected_updated_at is null or v_note.updated_at is distinct from p_expected_updated_at then
    raise exception 'soap_note_conflict';
  end if;
  update public.soap_notes set status = 'signed', signed_at = pg_catalog.clock_timestamp(),
    updated_at = pg_catalog.clock_timestamp()
    where workspace_id = p_workspace_id and id = p_chart_id returning * into v_note;
  -- CHART-PR-043: the last completed chart finishes the visit for the readers.
  perform private.clair_sync_consultation_chart_progress(p_workspace_id, p_encounter_id, auth.uid());
  v_audit := private.clair_record_chart_audit(p_workspace_id, p_encounter_id, p_chart_id, 'signed', p_request_id);
  return private.clair_chart_note_json(v_note) || v_audit;
end;
$function$;

revoke all on function public.clair_sign_encounter_chart(text, text, uuid, uuid, timestamp with time zone, text)
  from public, anon, service_role;
grant execute on function public.clair_sign_encounter_chart(text, text, uuid, uuid, timestamp with time zone, text)
  to authenticated;

create or replace function public.clair_create_encounter_chart(
  p_workspace_id text,
  p_actor_user_id text,
  p_encounter_id uuid,
  p_creation_request_id uuid,
  p_clinical_at timestamp with time zone default null::timestamp with time zone
)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare v_note public.soap_notes; v_audit jsonb;
begin
  perform private.clair_require_chart_encounter(p_workspace_id, p_encounter_id, p_actor_user_id);
  if p_creation_request_id is null or (p_clinical_at is not null and not pg_catalog.isfinite(p_clinical_at)) then
    raise exception 'invalid_chart_input';
  end if;
  select * into v_note from public.soap_notes where workspace_id = p_workspace_id
    and encounter_id = p_encounter_id and creation_request_id = p_creation_request_id;
  if found then
    if v_note.author_user_id is distinct from auth.uid() then raise exception 'actor_mismatch'; end if;
    return private.clair_chart_note_json(v_note) || pg_catalog.jsonb_build_object('idempotentReplay',true);
  end if;
  insert into public.soap_notes(workspace_id, encounter_id, author_user_id, clinical_at, creation_request_id)
    values(p_workspace_id, p_encounter_id, auth.uid(), coalesce(p_clinical_at, pg_catalog.clock_timestamp()), p_creation_request_id)
    returning * into v_note;
  -- CHART-PR-043: a new in-progress chart opens the visit again.
  perform private.clair_sync_consultation_chart_progress(p_workspace_id, p_encounter_id, auth.uid());
  v_audit := private.clair_record_chart_audit(p_workspace_id, p_encounter_id, v_note.id, 'created', p_creation_request_id::text);
  return private.clair_chart_note_json(v_note) || v_audit;
end;
$function$;

revoke all on function public.clair_create_encounter_chart(text, text, uuid, uuid, timestamp with time zone)
  from public, anon, service_role;
grant execute on function public.clair_create_encounter_chart(text, text, uuid, uuid, timestamp with time zone)
  to authenticated;

create or replace function private.clair_ensure_encounter_first_chart_internal(
  p_workspace_id text,
  p_actor_user_id text,
  p_encounter_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_audit jsonb;
  v_note public.soap_notes;
begin
  -- This encounter lock serializes call/start recovery with explicit chart creation.
  perform private.clair_require_chart_encounter(
    p_workspace_id,
    p_encounter_id,
    p_actor_user_id
  );

  select s.*
    into v_note
  from public.soap_notes s
  where s.workspace_id = p_workspace_id
    and s.encounter_id = p_encounter_id
    and s.status <> 'voided'
  order by s.created_at, s.id
  limit 1;

  if found then
    return private.clair_chart_note_json(v_note)
      || pg_catalog.jsonb_build_object('idempotentReplay', true);
  end if;

  insert into public.soap_notes (
    workspace_id,
    encounter_id,
    author_user_id,
    clinical_at
  ) values (
    p_workspace_id,
    p_encounter_id,
    auth.uid(),
    pg_catalog.clock_timestamp()
  )
  returning * into v_note;

  -- CHART-PR-043: a new in-progress chart opens the visit again.
  perform private.clair_sync_consultation_chart_progress(
    p_workspace_id,
    p_encounter_id,
    auth.uid()
  );

  v_audit := private.clair_record_chart_audit(
    p_workspace_id,
    p_encounter_id,
    v_note.id,
    'created'
  );

  return private.clair_chart_note_json(v_note) || v_audit;
end;
$function$;

revoke all on function private.clair_ensure_encounter_first_chart_internal(text, text, uuid)
  from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 3. Paying an invoice no longer changes the encounter
-- ---------------------------------------------------------------------------

create or replace function public.clair_save_billing_payment_status_review_base(
  p_workspace_id text,
  p_actor_user_id uuid,
  p_invoice_id uuid,
  p_action text,
  p_payment_method text,
  p_unpaid_reason text default null::text
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'private'
as $function$
declare
  v_invoice public.invoices%rowtype;
  v_now timestamptz := now();
begin
  if not private.clair_is_active_workspace_member(p_workspace_id) then
    raise exception 'workspace_membership_missing';
  end if;

  if p_action not in ('select_payment_method', 'mark_unpaid', 'complete_payment') then
    raise exception 'invoice_unavailable';
  end if;

  if p_payment_method not in ('card', 'cash', 'transfer', 'other') then
    raise exception 'invoice_unavailable';
  end if;

  select i.*
  into v_invoice
  from public.invoices i
  join public.encounters e
    on e.id = i.encounter_id
   and e.workspace_id = i.workspace_id
  where i.workspace_id = p_workspace_id
    and i.id = p_invoice_id
    and i.status in ('draft', 'issued', 'paid')
    and e.status <> 'cancelled';

  if v_invoice.id is null then
    raise exception 'invoice_unavailable';
  end if;

  if p_action = 'select_payment_method' then
    update public.invoices i
    set
      selected_payment_method = p_payment_method,
      updated_at = v_now
    where i.workspace_id = p_workspace_id
      and i.id = p_invoice_id;
  elsif p_action = 'mark_unpaid' then
    update public.invoices i
    set
      status = 'issued',
      payment_state = 'unpaid',
      selected_payment_method = p_payment_method,
      unpaid_reason = coalesce(nullif(btrim(p_unpaid_reason), ''), 'billing_unpaid'),
      issued_by_user_id = coalesce(i.issued_by_user_id, p_actor_user_id),
      issued_at = coalesce(i.issued_at, v_now),
      paid_at = null,
      updated_at = v_now
    where i.workspace_id = p_workspace_id
      and i.id = p_invoice_id;

    update public.payments p
    set status = 'cancelled'
    where p.workspace_id = p_workspace_id
      and p.invoice_id = p_invoice_id
      and p.status = 'approved';
  elsif p_action = 'complete_payment' then
    update public.invoices i
    set
      status = 'paid',
      payment_state = 'paid',
      selected_payment_method = p_payment_method,
      unpaid_reason = null,
      issued_by_user_id = coalesce(i.issued_by_user_id, p_actor_user_id),
      issued_at = coalesce(i.issued_at, v_now),
      paid_at = v_now,
      updated_at = v_now
    where i.workspace_id = p_workspace_id
      and i.id = p_invoice_id;

    insert into public.payments (
      workspace_id,
      invoice_id,
      payment_method,
      amount,
      status,
      paid_at,
      metadata,
      created_at
    )
    select
      p_workspace_id,
      p_invoice_id,
      p_payment_method,
      i.total_amount,
      'approved',
      v_now,
      jsonb_build_object('prototype', true, 'externalProvider', 'not_connected'),
      v_now
    from public.invoices i
    where i.workspace_id = p_workspace_id
      and i.id = p_invoice_id
      and not exists (
        select 1
        from public.payments existing
        where existing.workspace_id = p_workspace_id
          and existing.invoice_id = p_invoice_id
          and existing.status = 'approved'
      );

    update public.payments p
    set
      payment_method = p_payment_method,
      amount = i.total_amount,
      paid_at = v_now,
      metadata = coalesce(p.metadata, '{}'::jsonb) || jsonb_build_object('externalProvider', 'not_connected')
    from public.invoices i
    where p.workspace_id = p_workspace_id
      and p.invoice_id = p_invoice_id
      and p.status = 'approved'
      and i.workspace_id = p_workspace_id
      and i.id = p_invoice_id;

    -- CHART-PR-043: a paid invoice no longer closes the encounter. When no
    -- invoice of the visit is left to collect, its billing handoff entry is
    -- finished, so the reception queue stops showing the visit as 수납대기.
    update public.waiting_queue_entries q
    set
      status = 'done',
      finished_at = coalesce(q.finished_at, v_now)
    where q.workspace_id = p_workspace_id
      and q.encounter_id = v_invoice.encounter_id
      and q.queue_type = 'billing'
      and q.status in ('waiting', 'called', 'in_progress')
      and not exists (
        select 1
        from public.invoices open_invoice
        where open_invoice.workspace_id = p_workspace_id
          and open_invoice.encounter_id = v_invoice.encounter_id
          and open_invoice.status in ('draft', 'issued')
      );
  end if;

  return public.clair_get_billing_payment_status(p_workspace_id, p_invoice_id);
end;
$function$;

revoke all on function public.clair_save_billing_payment_status_review_base(text, uuid, uuid, text, text, text)
  from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 4. 접수 취소 and 호출 취소 need no confirmed order and no invoice
-- ---------------------------------------------------------------------------

create or replace function public.clair_cancel_reception_encounter(
  p_workspace_id text,
  p_actor_user_id text,
  p_encounter_id text,
  p_cancel_reason text
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'private', 'extensions', 'pg_temp'
as $function$
declare
  v_actor_user_id uuid;
  v_actor_membership_id uuid;
  v_encounter_id uuid;
  v_cancel_reason text := btrim(coalesce(p_cancel_reason, ''));
  v_encounter public.encounters%rowtype;
  v_queue public.waiting_queue_entries%rowtype;
  v_now timestamptz := pg_catalog.now();
  v_encounter_row jsonb;
  v_queue_row jsonb;
  v_before_snapshot jsonb;
  v_after_snapshot jsonb;
  v_audit_event jsonb;
  v_request_id text;
begin
  if auth.uid() is null
     or nullif(btrim(coalesce(p_actor_user_id, '')), '') is distinct from auth.uid()::text then
    raise exception 'actor_mismatch' using errcode = '42501';
  end if;

  v_actor_user_id := auth.uid();

  if not private.clair_is_active_workspace_member(p_workspace_id) then
    raise exception 'workspace_membership_missing' using errcode = '42501';
  end if;

  if not private.clair_current_user_has_workspace_permission(
    p_workspace_id,
    'reception:update'
  ) then
    raise exception 'permission_missing' using errcode = '42501';
  end if;

  select m.id
    into v_actor_membership_id
  from public.user_memberships m
  where m.workspace_id = p_workspace_id
    and m.user_id = v_actor_user_id
    and m.status = 'active'
  order by m.id
  limit 1;

  if v_actor_membership_id is null then
    raise exception 'workspace_membership_missing' using errcode = '42501';
  end if;

  begin
    v_request_id := nullif(
      btrim(
        coalesce(
          (nullif(pg_catalog.current_setting('request.headers', true), '')::jsonb)
            ->> 'x-request-id',
          ''
        )
      ),
      ''
    );
  exception
    when invalid_text_representation then
      v_request_id := null;
  end;

  if v_request_id is not null
     and v_request_id !~ '^[A-Za-z0-9._:-]{1,128}$' then
    v_request_id := null;
  end if;

  if pg_catalog.length(v_cancel_reason) = 0 then
    raise exception 'cancel_reason_required';
  end if;

  if pg_catalog.length(v_cancel_reason) > 500 then
    raise exception 'cancel_reason_too_long';
  end if;

  begin
    v_encounter_id := nullif(btrim(coalesce(p_encounter_id, '')), '')::uuid;
  exception
    when invalid_text_representation then
      raise exception 'encounter_unavailable';
  end;

  select e.*
    into v_encounter
  from public.encounters e
  where e.workspace_id = p_workspace_id
    and e.id = v_encounter_id
  for update;

  if v_encounter.id is null then
    raise exception 'encounter_unavailable';
  end if;

  if v_encounter.status = 'cancelled' then
    raise exception 'encounter_already_cancelled';
  end if;

  if v_encounter.status not in ('waiting', 'in_consultation') then
    raise exception 'encounter_not_cancelable';
  end if;

  select q.*
    into v_queue
  from public.waiting_queue_entries q
  where q.workspace_id = p_workspace_id
    and q.encounter_id = v_encounter.id
    and q.queue_type = 'consultation'
  for update;

  if v_queue.id is null then
    raise exception 'queue_entry_unavailable';
  end if;

  if v_queue.status = 'cancelled' then
    raise exception 'encounter_already_cancelled';
  end if;

  if v_queue.status not in ('waiting', 'called', 'in_progress') then
    raise exception 'encounter_not_cancelable';
  end if;

  -- CHART-PR-043: a visit with a confirmed order or an invoice stays.
  if exists (
    select 1
    from public.orders o
    where o.workspace_id = p_workspace_id
      and o.encounter_id = v_encounter.id
      and o.order_confirmation_status in ('confirmed', 'billed')
      and o.status <> 'cancelled'
  ) then
    raise exception 'encounter_has_confirmed_orders';
  end if;

  if exists (
    select 1
    from public.invoices i
    where i.workspace_id = p_workspace_id
      and i.encounter_id = v_encounter.id
      and i.status <> 'voided'
  ) then
    raise exception 'encounter_has_invoices';
  end if;

  v_before_snapshot := pg_catalog.jsonb_build_object(
    'status', v_encounter.status,
    'queueStatus', v_queue.status
  );

  update public.encounters e
  set
    status = 'cancelled',
    cancellation_reason = v_cancel_reason,
    updated_at = v_now
  where e.workspace_id = p_workspace_id
    and e.id = v_encounter.id
  returning e.* into v_encounter;

  update public.waiting_queue_entries q
  set
    status = 'cancelled',
    finished_at = v_now
  where q.workspace_id = p_workspace_id
    and q.id = v_queue.id
  returning q.* into v_queue;

  v_after_snapshot := pg_catalog.jsonb_build_object(
    'status', v_encounter.status,
    'queueStatus', v_queue.status,
    'reason', v_cancel_reason
  );

  v_audit_event := public.clair_append_audit_event(
    p_id => 'reception-cancel-' || pg_catalog.gen_random_uuid()::text,
    p_workspace_id => p_workspace_id,
    p_actor_user_id => v_actor_user_id,
    p_actor_membership_id => v_actor_membership_id,
    p_event_type => 'reception.encounter_cancelled',
    p_target_type => 'encounter',
    p_target_id => v_encounter.id::text,
    p_encounter_id => v_encounter.id,
    p_patient_id => v_encounter.patient_id,
    p_guardian_id => v_encounter.guardian_id,
    p_request_id => v_request_id,
    p_reason => v_cancel_reason,
    p_before_snapshot => v_before_snapshot,
    p_after_snapshot => v_after_snapshot,
    p_metadata => pg_catalog.jsonb_build_object(
      'source', 'reception-encounter-cancel-rpc'
    ),
    p_occurred_at => v_now
  );

  select pg_catalog.jsonb_build_object(
    'id', e.id::text,
    'workspaceId', e.workspace_id,
    'patientId', e.patient_id::text,
    'guardianId', e.guardian_id::text,
    'appointmentId', e.appointment_id::text,
    'primaryVeterinarianId', e.primary_veterinarian_id::text,
    'encounterNo', e.encounter_no,
    'receptionType', e.reception_type,
    'department', e.department,
    'durationMinutes', e.duration_minutes,
    'chiefComplaint', e.chief_complaint,
    'visitPurpose', e.visit_purpose,
    'receptionMemo', e.reception_memo,
    'status', e.status,
    'checkedInAt', e.checked_in_at,
    'checkedInByUserId', e.checked_in_by_user_id::text,
    'startedAt', e.started_at,
    'chartCompletedAt', e.chart_completed_at,
    'chartCompletedByUserId', e.chart_completed_by_user_id::text,
    'completedAt', e.completed_at,
    'cancellationReason', e.cancellation_reason,
    'createdAt', e.created_at,
    'updatedAt', e.updated_at
  )
    into v_encounter_row
  from public.encounters e
  where e.workspace_id = p_workspace_id
    and e.id = v_encounter.id;

  select pg_catalog.jsonb_build_object(
    'id', q.id::text,
    'workspaceId', q.workspace_id,
    'encounterId', q.encounter_id::text,
    'queueType', q.queue_type,
    'status', q.status,
    'priority', q.priority,
    'sortOrder', q.sort_order,
    'enteredAt', q.entered_at,
    'calledAt', q.called_at,
    'finishedAt', q.finished_at
  )
    into v_queue_row
  from public.waiting_queue_entries q
  where q.workspace_id = p_workspace_id
    and q.id = v_queue.id;

  return pg_catalog.jsonb_build_object(
    'encounter', v_encounter_row,
    'queueEntry', v_queue_row,
    'cancelledByUserId', v_actor_user_id::text,
    'auditHandledBy', 'database_transaction',
    'auditEventId', v_audit_event ->> 'id'
  );
end;
$function$;

revoke all on function public.clair_cancel_reception_encounter(text, text, text, text)
  from public, anon, service_role;
grant execute on function public.clair_cancel_reception_encounter(text, text, text, text)
  to authenticated;

create or replace function private.clair_return_consultation_to_waiting_internal(
  p_workspace_id text,
  p_actor_user_id text,
  p_encounter_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'private', 'pg_temp'
as $function$
declare
  v_encounter public.encounters%rowtype;
  v_queue public.waiting_queue_entries%rowtype;
  v_now timestamptz := now();
begin
  select *
  into v_encounter
  from public.encounters
  where workspace_id = p_workspace_id
    and id = p_encounter_id
    and status <> 'cancelled'
  for update;

  if v_encounter.id is null then
    raise exception 'encounter_unavailable';
  end if;

  select *
  into v_queue
  from public.waiting_queue_entries
  where workspace_id = p_workspace_id
    and encounter_id = p_encounter_id
    and queue_type = 'consultation'
    and status <> 'cancelled'
  for update;

  if v_queue.id is null then
    raise exception 'queue_entry_unavailable';
  end if;

  if v_encounter.status <> 'in_consultation' or v_queue.status <> 'in_progress' then
    raise exception 'stale_status';
  end if;

  -- CHART-PR-043: a visit with a confirmed order or an invoice stays called.
  if exists (
    select 1
    from public.orders o
    where o.workspace_id = p_workspace_id
      and o.encounter_id = p_encounter_id
      and o.order_confirmation_status in ('confirmed', 'billed')
      and o.status <> 'cancelled'
  ) then
    raise exception 'encounter_has_confirmed_orders';
  end if;

  if exists (
    select 1
    from public.invoices i
    where i.workspace_id = p_workspace_id
      and i.encounter_id = p_encounter_id
      and i.status <> 'voided'
  ) then
    raise exception 'encounter_has_invoices';
  end if;

  update public.encounters
  set status = 'waiting', started_at = null, updated_at = v_now
  where id = v_encounter.id
  returning * into v_encounter;

  update public.waiting_queue_entries
  set status = 'waiting'
  where id = v_queue.id
  returning * into v_queue;

  return jsonb_build_object(
    'encounter', row_to_json(v_encounter),
    'queueEntry', row_to_json(v_queue)
  );
end;
$function$;

revoke all on function private.clair_return_consultation_to_waiting_internal(text, text, uuid)
  from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 5. Home snapshot: presence bounded to today, open chart authors per visit
-- ---------------------------------------------------------------------------

create or replace function private.clair_get_home_operations_source_snapshot_v2(
  p_workspace_id text,
  p_date date,
  p_include_completed boolean default false,
  p_include_cancelled boolean default false
)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'pg_catalog'
as $function$
declare
  v_chart boolean;
  v_billing boolean;
  v_rows jsonb;
  -- CHART-PR-043: presence is bounded to the current Seoul date.
  v_today date := (now() at time zone 'Asia/Seoul')::date;
begin
  if auth.uid() is null or not private.clair_current_user_has_workspace_permission(p_workspace_id, 'reception:view') then
    raise exception 'home_permission_denied' using errcode = '42501';
  end if;
  if p_date is null or p_include_completed is null or p_include_cancelled is null then
    raise exception 'invalid_home_filters' using errcode = '22023';
  end if;
  v_chart := private.clair_current_user_has_workspace_permission(p_workspace_id, 'chart:view');
  v_billing := private.clair_current_user_has_workspace_permission(p_workspace_id, 'billing:view');

  with appointments as materialized (
    select r.* from public.appointments r where r.workspace_id = p_workspace_id
      and private.clair_home_includes_source(coalesce(r.scheduled_start_at, r.created_at),
        case when r.status = 'checked_in' then 'completed'
          when r.status in ('cancelled','no_show') then 'cancelled' else 'waiting' end,
        p_date, p_include_completed, p_include_cancelled)
  ), queues as materialized (
    select r.* from public.waiting_queue_entries r
    join public.encounters e on e.workspace_id = r.workspace_id and e.id = r.encounter_id
    where r.workspace_id = p_workspace_id
      and (r.queue_type = 'reception' or (r.queue_type = 'consultation' and v_chart))
      and private.clair_home_includes_source(r.entered_at,
        case when r.status = 'cancelled' or e.status = 'cancelled' then 'cancelled'
          when r.status = 'done' or e.status in ('completed','ready_for_billing') then 'completed'
          else 'waiting' end, p_date, p_include_completed, p_include_cancelled)
  ), invoices as materialized (
    select r.* from public.invoices r
    cross join lateral (
      select min(l.created_at) as first_line_at,
        bool_or(l.billing_candidate_id is not null or o.billing_candidate_id is not null) as has_candidate
      from public.invoice_lines l
      left join public.orders o on o.workspace_id = l.workspace_id and o.id = l.order_id
      where l.workspace_id = p_workspace_id and l.invoice_id = r.id
    ) lines
    where r.workspace_id = p_workspace_id and v_billing and lines.has_candidate
      and private.clair_home_includes_source(coalesce(r.billing_requested_at, lines.first_line_at, r.created_at),
        case when r.status = 'paid' or r.payment_state = 'paid' then 'completed'
          when r.status in ('voided','refunded') or r.payment_state = 'refunded' then 'cancelled'
          else 'waiting' end, p_date, p_include_completed, p_include_cancelled)
  ), fulfillment as materialized (
    select * from private.clair_home_fulfillment_source_rows(p_workspace_id, p_date, p_include_completed, p_include_cancelled)
  ), encounter_ids as (
    select r.id from public.encounters r where r.workspace_id = p_workspace_id
      and (
        -- Current presence ignores selected day and flags. CHART-PR-043: it is
        -- bounded to visits checked in today (Seoul), because a called visit
        -- never leaves `in_consultation`. An earlier visit with a chart still
        -- in progress arrives through its queue row below.
        (
          r.status in ('waiting','in_consultation','ordered')
          and r.checked_in_at >= v_today::timestamp at time zone 'Asia/Seoul'
          and r.checked_in_at < (v_today + 1)::timestamp at time zone 'Asia/Seoul'
        )
        or private.clair_home_includes_source(r.checked_in_at,
          case when r.status = 'waiting' then 'waiting'
            when r.status = 'cancelled' then 'cancelled' else 'completed' end,
          p_date, p_include_completed, p_include_cancelled)
      )
    union select r.id from public.encounters r join appointments a on a.id = r.appointment_id
      where r.workspace_id = p_workspace_id
    union select encounter_id from queues
    union select encounter_id from invoices
    union select encounter_id from fulfillment
  ), encounters as materialized (
    select r.* from public.encounters r join encounter_ids i on i.id = r.id where r.workspace_id = p_workspace_id
  ), retained_queues as materialized (
    select * from queues
    union
    -- Preserve reception suppression even when the queue itself is terminal or
    -- outside the day. Otherwise an encounter dependency invents reception work.
    select q.* from public.waiting_queue_entries q join encounters e on e.id = q.encounter_id
      where q.workspace_id = p_workspace_id and q.queue_type = 'reception'
  ), invoice_lines as materialized (
    -- All lines determine count, totals and fallback timestamps, not just anchors.
    select r.* from public.invoice_lines r join invoices i on i.id = r.invoice_id where r.workspace_id = p_workspace_id
  ), patient_ids as (
    select patient_id id from appointments union select patient_id from encounters
  ), guardian_ids as (
    select guardian_id id from appointments union select guardian_id from encounters union select guardian_id from invoices
  )
  select jsonb_build_object(
    'appointments', coalesce((select jsonb_agg(to_jsonb(page) order by page.id) from (
      select r.id, r.workspace_id, r.patient_id, r.guardian_id, r.scheduled_start_at, r.visit_purpose, r.symptom_note,
        r.status, r.created_by_user_id, r.created_at, r.updated_at,
        coalesce((select jsonb_agg(a.assignee_user_id order by a.assignee_user_id) from public.appointment_staff_assignments a
          where a.workspace_id = p_workspace_id and a.appointment_id = r.id), '[]'::jsonb) as assigned_staff_user_ids
      from appointments r) page), '[]'::jsonb),
    'encounters', coalesce((select jsonb_agg(to_jsonb(page) order by page.id) from (
      select r.id, r.workspace_id, r.patient_id, r.guardian_id, r.appointment_id, r.primary_veterinarian_id,
        r.reception_type, r.chief_complaint, r.visit_purpose, r.status, r.checked_in_at, r.checked_in_by_user_id,
        -- CHART-PR-043: when every chart of the visit was completed; null while one is in progress.
        r.chart_completed_at,
        coalesce((select jsonb_agg(a.assignee_user_id order by a.assignee_user_id) from public.encounter_staff_assignments a
          where a.workspace_id = p_workspace_id and a.encounter_id = r.id), '[]'::jsonb) as assigned_staff_user_ids,
        -- CHART-PR-043: authors (진료의) of the visit's in-progress charts.
        case when v_chart then
          coalesce((select jsonb_agg(distinct s.author_user_id order by s.author_user_id) from public.soap_notes s
            where s.workspace_id = p_workspace_id and s.encounter_id = r.id
              and s.status in ('draft','autosaved') and s.author_user_id is not null), '[]'::jsonb)
          else '[]'::jsonb end as open_chart_author_user_ids
      from encounters r) page), '[]'::jsonb),
    'waiting_queue_entries', coalesce((select jsonb_agg(to_jsonb(page) order by page.id) from (
      select r.id, r.workspace_id, r.encounter_id, r.queue_type, r.status, r.priority, r.entered_at, r.called_at, r.finished_at
      from retained_queues r) page), '[]'::jsonb),
    'patients', coalesce((select jsonb_agg(to_jsonb(page) order by page.id) from (
      select r.id, r.workspace_id, r.name from public.patients r join patient_ids i on i.id = r.id
      where r.workspace_id = p_workspace_id) page), '[]'::jsonb),
    'guardians', coalesce((select jsonb_agg(to_jsonb(page) order by page.id) from (
      select r.id, r.workspace_id, r.name from public.guardians r join guardian_ids i on i.id = r.id
      where r.workspace_id = p_workspace_id) page), '[]'::jsonb),
    'invoices', coalesce((select jsonb_agg(to_jsonb(page) order by page.id) from (
      select r.id, r.workspace_id, r.encounter_id, r.guardian_id, r.invoice_no, r.status, r.total_amount,
        r.issued_at, r.paid_at, r.payment_state, r.billing_requested_at, r.created_at from invoices r) page), '[]'::jsonb),
    'invoice_lines', coalesce((select jsonb_agg(to_jsonb(page) order by page.id) from (
      select r.id, r.workspace_id, r.invoice_id, r.order_id, r.line_total, r.billing_candidate_id, r.created_at, r.updated_at
      from invoice_lines r) page), '[]'::jsonb),
    'orders', coalesce((select jsonb_agg(to_jsonb(page) order by page.id) from (
      select r.id, r.workspace_id, r.billing_candidate_id from public.orders r
      where r.workspace_id = p_workspace_id and r.billing_candidate_id is not null
        and exists (select 1 from invoice_lines l where l.order_id = r.id)) page), '[]'::jsonb),
    'user_memberships', coalesce((select jsonb_agg(to_jsonb(page) order by page.id) from (
      select r.id, r.workspace_id, r.user_id,
        (select jsonb_build_object('display_name', u.display_name) from public.users u where u.id = r.user_id) as users
      from public.user_memberships r where r.workspace_id = p_workspace_id) page), '[]'::jsonb)
  ) into v_rows;
  return v_rows;
end;
$function$;

revoke all on function private.clair_get_home_operations_source_snapshot_v2(text, date, boolean, boolean)
  from public, anon, service_role;
grant execute on function private.clair_get_home_operations_source_snapshot_v2(text, date, boolean, boolean)
  to authenticated;

-- ---------------------------------------------------------------------------
-- 6. Staff status: 진료중 only while the consultation entry is in progress
-- ---------------------------------------------------------------------------

create or replace function private.clair_staff_current_work_status_snapshot(
  p_workspace_id text,
  p_user_id text,
  p_day date
)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public', 'private', 'pg_temp'
as $function$
declare
  v_user_id uuid := nullif(p_user_id, '')::uuid;
  v_staff_profile_id uuid;
  v_timezone text;
  v_local_now timestamp;
  v_local_today date;
  v_target_minutes integer;
  v_operating_schedule jsonb;
  v_shift record;
  v_clock_out_at timestamptz;
  v_room_name text;
  v_state text;
  v_source text := 'schedule';
begin
  if not private.clair_is_active_workspace_member(p_workspace_id) then
    raise exception using
      errcode = '42501',
      message = 'staff_current_work_workspace_membership_required';
  end if;

  select profile.id, workspace.timezone
    into v_staff_profile_id, v_timezone
  from public.user_memberships membership
  join public.users app_user
    on app_user.id = membership.user_id
   and app_user.status = 'active'
  join public.workspaces workspace
    on workspace.id = membership.workspace_id
  left join public.hospital_schedule_staff_profiles profile
    on profile.workspace_id = membership.workspace_id
   and profile.membership_id = membership.id
  where membership.workspace_id = p_workspace_id
    and membership.user_id = v_user_id
    and membership.status = 'active';

  if v_timezone is null then
    return null;
  end if;

  v_local_now := timezone(v_timezone, now());
  v_local_today := v_local_now::date;
  v_target_minutes := case
    when p_day < v_local_today then 1440
    when p_day > v_local_today then -1
    else extract(hour from v_local_now)::integer * 60
      + extract(minute from v_local_now)::integer
  end;
  v_operating_schedule := private.clair_resolve_effective_operating_hours(
    p_workspace_id,
    p_day
  );

  select
    shift.id,
    shift.start_minutes,
    shift.end_minutes,
    shift.shift_kind,
    shift.leave_subtype
    into v_shift
  from public.hospital_schedule_shifts shift
  join public.hospital_schedule_weeks schedule_week
    on schedule_week.id = shift.schedule_week_id
   and schedule_week.workspace_id = p_workspace_id
   and schedule_week.publication_state in ('published', 'changed')
  where shift.workspace_id = p_workspace_id
    and shift.staff_profile_id = v_staff_profile_id
    and shift.shift_date = p_day
  order by
    case when shift.shift_kind in ('leave', 'off') then 0 else 1 end,
    case
      when v_target_minutes between shift.start_minutes and shift.end_minutes - 1 then 0
      when v_target_minutes < shift.start_minutes then 1
      else 2
    end,
    shift.start_minutes
  limit 1;

  if v_shift.id is null then
    if coalesce((v_operating_schedule->>'isOpen')::boolean, false) = false then
      return jsonb_build_object(
        'date', p_day,
        'state', 'hospital_closed',
        'startMinutes', null,
        'endMinutes', null,
        'detailLabel', null,
        'source', 'operating_hours'
      );
    end if;
    return null;
  end if;

  if v_shift.shift_kind = 'leave' then
    v_state := case
      when v_shift.leave_subtype = 'same_day' then 'same_day_leave'
      else 'leave'
    end;
  elsif v_shift.shift_kind = 'off' then
    v_state := 'off';
  else
    select entry.clock_out_at
      into v_clock_out_at
    from public.hospital_time_clock_entries entry
    where entry.workspace_id = p_workspace_id
      and entry.staff_profile_id = v_staff_profile_id
      and entry.shift_id = v_shift.id
    order by entry.clock_in_at desc
    limit 1;

    if v_clock_out_at is not null then
      v_state := 'clocked_out';
      v_source := 'time_clock';
    else
      select call_event.room_name
        into v_room_name
      from public.encounters encounter
      join public.encounter_call_events call_event
        on call_event.workspace_id = encounter.workspace_id
       and call_event.encounter_id = encounter.id
      where encounter.workspace_id = p_workspace_id
        and encounter.primary_veterinarian_id = v_user_id
        and encounter.status = 'in_consultation'
        -- CHART-PR-043: a called visit stays `in_consultation`, so the
        -- consultation entry decides whether the vet is in a consultation.
        and exists (
          select 1
          from public.waiting_queue_entries queue_entry
          where queue_entry.workspace_id = encounter.workspace_id
            and queue_entry.encounter_id = encounter.id
            and queue_entry.queue_type = 'consultation'
            and queue_entry.status = 'in_progress'
        )
        and timezone(v_timezone, encounter.checked_in_at)::date = p_day
        and nullif(trim(call_event.room_name), '') is not null
      order by call_event.created_at desc
      limit 1;

      if v_room_name is not null then
        v_state := 'in_consultation';
        v_source := 'encounter';
      elsif v_target_minutes >= v_shift.end_minutes then
        v_state := 'shift_ended';
      elsif v_target_minutes < v_shift.start_minutes then
        v_state := 'scheduled';
      else
        v_state := 'working';
      end if;
    end if;
  end if;

  return jsonb_build_object(
    'date', p_day,
    'state', v_state,
    'startMinutes', v_shift.start_minutes,
    'endMinutes', v_shift.end_minutes,
    'detailLabel', case when v_state = 'in_consultation' then v_room_name else null end,
    'source', v_source
  );
end;
$function$;

revoke all on function private.clair_staff_current_work_status_snapshot(text, text, date)
  from public, anon, service_role;
grant execute on function private.clair_staff_current_work_status_snapshot(text, text, date)
  to authenticated;

create or replace function private.clair_staff_current_work_status_snapshot_v2(
  p_workspace_id text,
  p_user_id text,
  p_day date
)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public', 'private', 'pg_temp'
as $function$
declare
  v_user_id uuid := nullif(p_user_id, '')::uuid;
  v_staff_profile_id uuid;
  v_timezone text;
  v_local_now timestamp;
  v_local_today date;
  v_target_minutes integer;
  v_operating_schedule jsonb;
  v_shift record;
  v_room_name text;
  v_state text;
  v_source text := 'schedule';
begin
  if not private.clair_is_active_workspace_member(p_workspace_id) then
    raise exception using errcode = '42501', message = 'staff_current_work_workspace_membership_required';
  end if;

  if not private.clair_schedule_v2_can_read_profile(p_workspace_id, v_user_id) then
    raise exception using errcode = '42501', message = 'staff_current_work_not_owned';
  end if;

  select profile.id, workspace.timezone
    into v_staff_profile_id, v_timezone
  from public.user_memberships membership
  join public.users app_user
    on app_user.id = membership.user_id
   and app_user.status = 'active'
  join public.workspaces workspace
    on workspace.id = membership.workspace_id
  left join public.hospital_schedule_staff_profiles profile
    on profile.workspace_id = membership.workspace_id
   and profile.membership_id = membership.id
  where membership.workspace_id = p_workspace_id
    and membership.user_id = v_user_id
    and membership.status = 'active';

  if v_timezone is null then return null; end if;
  v_local_now := timezone(v_timezone, now());
  v_local_today := v_local_now::date;
  v_target_minutes := case
    when p_day < v_local_today then 1440
    when p_day > v_local_today then -1
    else extract(hour from v_local_now)::integer * 60 + extract(minute from v_local_now)::integer
  end;
  v_operating_schedule := private.clair_resolve_effective_operating_hours(p_workspace_id, p_day);

  select * into v_shift
  from (
    select
      entry.id,
      entry.start_minutes,
      entry.end_minutes,
      entry.entry_kind as shift_kind,
      entry.leave_subtype,
      0 as entry_priority
    from public.hospital_schedule_non_work_entries entry
    join public.hospital_schedule_revisions revision
      on revision.id = entry.schedule_revision_id
     and revision.workspace_id = p_workspace_id
     and revision.state = 'published'
    join public.hospital_schedule_weeks schedule_week
      on schedule_week.id = revision.schedule_week_id
     and schedule_week.workspace_id = p_workspace_id
     and schedule_week.latest_published_revision_id = revision.id
    where entry.workspace_id = p_workspace_id
      and entry.staff_profile_id = v_staff_profile_id
      and entry.entry_date = p_day
    union all
    select
      block.id,
      block.start_minutes,
      block.end_minutes,
      block.work_kind as shift_kind,
      null::text as leave_subtype,
      1 as entry_priority
    from public.hospital_schedule_work_blocks block
    join public.hospital_schedule_revisions revision
      on revision.id = block.schedule_revision_id
     and revision.workspace_id = p_workspace_id
     and revision.state = 'published'
    join public.hospital_schedule_weeks schedule_week
      on schedule_week.id = revision.schedule_week_id
     and schedule_week.workspace_id = p_workspace_id
     and schedule_week.latest_published_revision_id = revision.id
    where block.workspace_id = p_workspace_id
      and block.staff_profile_id = v_staff_profile_id
      and block.shift_date = p_day
  ) candidate
  order by
    candidate.entry_priority,
    case
      when v_target_minutes between candidate.start_minutes and candidate.end_minutes - 1 then 0
      when v_target_minutes < candidate.start_minutes then 1
      else 2
    end,
    candidate.start_minutes
  limit 1;

  if v_shift.id is null then
    if coalesce((v_operating_schedule->>'isOpen')::boolean, false) = false then
      return jsonb_build_object('date', p_day, 'state', 'hospital_closed', 'startMinutes', null, 'endMinutes', null, 'detailLabel', null, 'source', 'operating_hours');
    end if;
    return null;
  end if;

  if v_shift.shift_kind = 'leave' then
    v_state := case when v_shift.leave_subtype = 'same_day' then 'same_day_leave' else 'leave' end;
  elsif v_shift.shift_kind = 'off' then
    v_state := 'off';
  else
    select call_event.room_name into v_room_name
    from public.encounters encounter
    join public.encounter_call_events call_event
      on call_event.workspace_id = encounter.workspace_id
     and call_event.encounter_id = encounter.id
    where encounter.workspace_id = p_workspace_id
      and encounter.primary_veterinarian_id = v_user_id
      and encounter.status = 'in_consultation'
      -- CHART-PR-043: a called visit stays `in_consultation`, so the
      -- consultation entry decides whether the vet is in a consultation.
      and exists (
        select 1
        from public.waiting_queue_entries queue_entry
        where queue_entry.workspace_id = encounter.workspace_id
          and queue_entry.encounter_id = encounter.id
          and queue_entry.queue_type = 'consultation'
          and queue_entry.status = 'in_progress'
      )
      and timezone(v_timezone, encounter.checked_in_at)::date = p_day
      and nullif(trim(call_event.room_name), '') is not null
    order by call_event.created_at desc
    limit 1;

    if v_room_name is not null then
      v_state := 'in_consultation';
      v_source := 'encounter';
    elsif v_target_minutes >= v_shift.end_minutes then
      v_state := 'shift_ended';
    elsif v_target_minutes < v_shift.start_minutes then
      v_state := 'scheduled';
    else
      v_state := 'working';
    end if;
  end if;

  return jsonb_build_object(
    'date', p_day,
    'state', v_state,
    'startMinutes', v_shift.start_minutes,
    'endMinutes', v_shift.end_minutes,
    'detailLabel', case when v_state = 'in_consultation' then v_room_name else null end,
    'source', v_source
  );
end;
$function$;

revoke all on function private.clair_staff_current_work_status_snapshot_v2(text, text, date)
  from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 7. A finished called visit is not a copy target and its 접수 정보 is locked
-- ---------------------------------------------------------------------------

-- Normalized past visits read as `in_consultation`, so these two readers of
-- encounter status follow chart state. Only the marked predicate changes.

create or replace function public.clair_advanced_chart_transfer(
  p_workspace_id text,
  p_action text,
  p_input jsonb
)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare w text:=p_workspace_id; actor uuid:=auth.uid(); src public.soap_notes; dest public.soap_notes; e public.encounters;
  source_row jsonb; target_row jsonb; changes jsonb; req uuid:=(p_input->>'requestId')::uuid; selection jsonb:=p_input->'selection';
  pending private.clair_chart_copy_pending; receipt private.clair_chart_copy_receipts; result jsonb; k text; tot int:=0; first_id uuid; first_status text;
begin
 if actor is null or not private.clair_is_active_workspace_member(w) or not private.clair_current_user_has_workspace_permission(w,'chart:view') or not private.clair_current_user_has_workspace_permission(w,'chart:update') then raise exception 'permission_missing' using errcode='42501'; end if;
 if p_action='visits' then
   select coalesce(jsonb_agg(v order by dt desc),'[]'::jsonb) into result from (
    select e1.created_at dt,jsonb_build_object('id',e1.id,'patientId',p.id,'patient',p.name,'guardian',coalesce(g.name,''),'status',e1.status,'visitAt',coalesce(e1.checked_in_at,e1.created_at),'purpose',e1.visit_purpose) v
    from public.encounters e1 join public.patients p on p.workspace_id=w and p.id=e1.patient_id and p.status<>'soft_deleted' left join public.guardians g on g.id=e1.guardian_id and g.workspace_id=w and g.status<>'soft_deleted'
    -- CHART-PR-043: a called visit is a copy target only while a chart is in progress.
    where e1.workspace_id=w and (e1.status='waiting' or (e1.status in ('in_consultation','ordered') and exists(
      select 1 from public.soap_notes s1 where s1.workspace_id=w and s1.encounter_id=e1.id and s1.status in ('draft','autosaved'))))
    order by e1.created_at desc,e1.id) list; return result;
 end if;
 if p_action='discard' then delete from private.clair_chart_copy_pending where workspace_id=w and actor_id=actor and id=(p_input->>'id')::uuid; return '{}'::jsonb; end if;
 select * into e from public.encounters where workspace_id=w and id=(p_input->>'encounterId')::uuid for update;
 if e.id is null or e.patient_id is distinct from (p_input->>'patientId')::uuid or e.status='cancelled' then raise exception 'encounter_unavailable'; end if;
 if p_action='pending' then
   select s.id, s.status into first_id, first_status from public.soap_notes s where s.workspace_id=w and s.encounter_id=e.id and s.status<>'voided' order by s.created_at,s.id limit 1;
   if e.status not in ('in_consultation','ordered') or first_status not in ('draft','autosaved') or first_id is null or first_id is distinct from (p_input->>'targetId')::uuid then return 'null'::jsonb; end if;
   with eligible as (
     select p.id,p.intent,p.actor_id=actor as mine,coalesce(u.display_name,'미기록') as selector
     from private.clair_chart_copy_pending p
     left join public.users u on u.id=p.actor_id
   join public.patients target on target.workspace_id=w and target.id=e.patient_id and target.status<>'soft_deleted'
   join public.soap_notes n on n.workspace_id=p.workspace_id and n.id=p.source_id and n.status<>'voided'
   join public.encounters se on se.workspace_id=w and se.id=n.encounter_id and se.status<>'cancelled'
   join public.patients sp on sp.workspace_id=w and sp.id=se.patient_id and sp.status<>'soft_deleted'
   where p.workspace_id=w and (p.actor_id=actor or e.primary_veterinarian_id=actor) and p.encounter_id=e.id and p.patient_id=e.patient_id
   )
   select x.intent||jsonb_build_object('id',x.id,'canDiscard',x.mine,'choices',
     (select jsonb_agg(jsonb_build_object('id',id,'selector',selector) order by mine desc,id) from eligible))
   into result from eligible x where p_input->>'pendingId' is null or x.id=(p_input->>'pendingId')::uuid
   order by x.mine desc,x.id limit 1;
   if jsonb_array_length(result#>'{selection,orders}')>0 and not private.clair_current_user_has_workspace_permission(w,'service_catalog:view') then
     return jsonb_set(result,'{selection,orders}','[]') || jsonb_build_object('orderPermissionRequired',true);
   end if;
   return coalesce(result,'null'::jsonb);
 end if;
 if pg_column_size(p_input)>100000 or req is null or p_action not in ('apply','park') then raise exception 'invalid_request'; end if;
 if jsonb_typeof(selection->'orders')='array' and selection->'orders'<>'[]'::jsonb
    and not private.clair_current_user_has_workspace_permission(w,'service_catalog:view') then
   raise exception 'catalog_permission_missing' using errcode='42501';
 end if;
 perform pg_advisory_xact_lock(hashtextextended(w||actor::text||req::text,0));
 select * into receipt from private.clair_chart_copy_receipts where workspace_id=w and actor_id=actor and request_id=req;
 if found then if receipt.payload is distinct from p_input or p_action<>'apply' then raise exception 'request_conflict'; end if; return receipt.result; end if;
 -- Keep patient archival and this transfer in transaction order, including first-chart resumes.
 perform 1 from public.patients p where p.workspace_id=w and p.id=e.patient_id and p.status<>'soft_deleted' for share;
 if not found then raise exception 'target_patient_deleted'; end if;
 select * into src from public.soap_notes where workspace_id=w and id=(p_input->>'sourceId')::uuid and status<>'voided' for share;
 if src.id is null then raise exception 'source_unavailable'; end if;
 source_row:=private.clair_search_chart(src);
 if source_row is null or source_row->>'version' is distinct from p_input->>'sourceVersion' then raise exception 'revision_conflict'; end if;
 foreach k in array array['paragraphs','diagnoses','orders'] loop
   if jsonb_typeof(selection->k) is distinct from 'array' then raise exception 'invalid_selection'; end if;
   tot:=tot+jsonb_array_length(selection->k);
   if exists(select 1 from jsonb_array_elements(selection->k) x(a) where not exists(
     select 1 from jsonb_array_elements(source_row->k) y(b) where b->>'id'=a->>'id'
       and (k<>'paragraphs' or b->>'section' is not null) and (k<>'orders' or (b->>'available')::boolean)
   )) then raise exception 'invalid_selection'; end if;
   if exists(select 1 from jsonb_array_elements(selection->k) x(a) group by a->>'id' having count(*)>1) then raise exception 'invalid_selection'; end if;
 end loop;
 if (selection - array['paragraphs','diagnoses','orders']) <> '{}'::jsonb or tot<1 or tot>200 then raise exception 'invalid_selection'; end if;
 if p_action='park' then
   if e.status<>'waiting' then raise exception 'stale_status'; end if;
   select * into pending from private.clair_chart_copy_pending where workspace_id=w and actor_id=actor and encounter_id=e.id;
   if found then if pending.id=req and pending.intent=p_input then return jsonb_build_object('id',req); end if; raise exception 'pending_exists'; end if;
   insert into private.clair_chart_copy_pending values(req,w,actor,e.id,e.patient_id,src.id,p_input);return jsonb_build_object('id',req);
 end if;
 perform private.clair_require_chart_encounter(w,e.id,actor::text,true);
 if p_input->>'pendingId' is not null then
   select * into pending from private.clair_chart_copy_pending where workspace_id=w and (actor_id=actor or e.primary_veterinarian_id=actor)
     and encounter_id=e.id and patient_id=e.patient_id and id=(p_input->>'pendingId')::uuid for update;
   select s.id into first_id from public.soap_notes s where s.workspace_id=w and s.encounter_id=e.id and s.status<>'voided' order by s.created_at,s.id limit 1;
   if pending.id is not null and jsonb_array_length(pending.intent#>'{selection,orders}')>0
      and not private.clair_current_user_has_workspace_permission(w,'service_catalog:view') then raise exception 'catalog_permission_missing' using errcode='42501'; end if;
   if pending.id is null or pending.source_id<>src.id or pending.intent->>'sourceVersion' is distinct from source_row->>'version' or first_id is null or first_id is distinct from (p_input->>'targetId')::uuid or coalesce((p_input->>'newChart')::boolean,false) then raise exception 'invalid_resume'; end if;
 end if;
 if coalesce((p_input->>'newChart')::boolean,false) then
   if p_input->>'targetId' is not null then raise exception 'invalid_request'; end if;
   result:=public.clair_create_encounter_chart(w,actor::text,e.id,req,now());
   if coalesce((result->>'idempotentReplay')::boolean,false) then raise exception 'request_conflict'; end if;
   select * into dest from public.soap_notes where id=(result->>'id')::uuid and workspace_id=w;
 else
   select * into dest from public.soap_notes where workspace_id=w and encounter_id=e.id and id=(p_input->>'targetId')::uuid for update;
   target_row:=private.clair_search_chart(dest);
   if dest.id is null or target_row is null or target_row->>'version' is distinct from p_input->>'targetVersion' then raise exception 'revision_conflict'; end if;
 end if;
 if dest.id is null or src.id=dest.id or dest.status not in ('draft','autosaved') then raise exception 'target_unavailable'; end if;
 changes:=private.clair_copy_soap(w,source_row,dest,selection->'paragraphs',req);
 changes:=changes||private.clair_copy_diagnoses(w,source_row,dest,selection->'diagnoses');
 changes:=changes||private.clair_copy_orders(w,source_row,dest,selection->'orders');
 result:=jsonb_build_object('chartId',dest.id,'encounterId',e.id,'patientId',e.patient_id,'visitAt',coalesce(e.checked_in_at,e.created_at),'requestId',req,'unchanged',jsonb_array_length(changes)=0);
 insert into private.clair_chart_copy_receipts(workspace_id,actor_id,request_id,selected_by,payload,result,changes)
 values(w,actor,req,coalesce(pending.actor_id,actor),p_input,result,changes);
 if pending.id is not null then delete from private.clair_chart_copy_pending where id=pending.id; end if;
 return result;
end; $function$;

revoke all on function public.clair_advanced_chart_transfer(text, text, jsonb)
  from public, anon, service_role;
grant execute on function public.clair_advanced_chart_transfer(text, text, jsonb)
  to authenticated;

-- Grants of this function are left exactly as they are (no statement here).
create or replace function public.clair_update_reception_encounter(
  p_workspace_id text,
  p_actor_user_id text,
  p_encounter_id text,
  p_patch jsonb
)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_department text := nullif(btrim(p_patch->>'department'), '');
  v_duration_minutes integer := nullif(p_patch->>'durationMinutes', '')::integer;
  v_memo text := nullif(btrim(p_patch->>'memo'), '');
  v_primary_veterinarian_id uuid := nullif(p_patch->>'primaryVeterinarianId', '')::uuid;
  v_visit_purpose text := nullif(btrim(p_patch->>'visitPurpose'), '');
  v_weight_kg numeric(6,2) := nullif(p_patch->>'weightKg', '')::numeric(6,2);
  v_actor_user_id uuid := nullif(p_actor_user_id, '')::uuid;
  v_encounter public.encounters%rowtype;
  v_patient public.patients%rowtype;
  v_queue_entry public.waiting_queue_entries%rowtype;
begin
  if v_actor_user_id is null or not exists (
    select 1
      from public.user_memberships m
     where m.workspace_id = p_workspace_id
       and m.user_id = v_actor_user_id
       and m.status = 'active'
  ) then
    raise exception 'workspace_membership_missing';
  end if;

  select *
    into v_encounter
    from public.encounters
   where workspace_id = p_workspace_id
     and (id::text = p_encounter_id or encounter_no = p_encounter_id)
   limit 1;

  if v_encounter.id is null then
    raise exception 'encounter_unavailable';
  end if;

  if v_encounter.status not in ('waiting', 'in_consultation') then
    raise exception 'encounter_not_editable';
  end if;

  -- CHART-PR-043: a called visit is editable only while a chart is in progress,
  -- that is, while its consultation entry is not `done`.
  if v_encounter.status = 'in_consultation' and exists (
    select 1
      from public.waiting_queue_entries q
     where q.workspace_id = p_workspace_id
       and q.encounter_id = v_encounter.id
       and q.queue_type = 'consultation'
       and q.status = 'done'
  ) then
    raise exception 'encounter_not_editable';
  end if;

  if v_duration_minutes is not null and v_duration_minutes <= 0 then
    raise exception 'invalid_duration_minutes';
  end if;

  if v_weight_kg is not null and v_weight_kg <= 0 then
    raise exception 'invalid_weight_kg';
  end if;

  if v_primary_veterinarian_id is not null and not exists (
    select 1
      from public.users u
      join public.user_memberships m on m.user_id = u.id
     where u.id = v_primary_veterinarian_id
       and u.status = 'active'
       and m.workspace_id = p_workspace_id
       and m.status = 'active'
       and 'vet' = any(m.roles)
  ) then
    raise exception 'primary_veterinarian_unavailable';
  end if;

  update public.encounters
     set department = v_department,
         duration_minutes = coalesce(v_duration_minutes, duration_minutes),
         primary_veterinarian_id = v_primary_veterinarian_id,
         chief_complaint = coalesce(v_visit_purpose, chief_complaint),
         visit_purpose = coalesce(v_visit_purpose, visit_purpose),
         reception_memo = v_memo,
         updated_at = now()
   where id = v_encounter.id
   returning * into v_encounter;

  select *
    into v_patient
    from public.patients
   where workspace_id = p_workspace_id
     and id = v_encounter.patient_id
     and status = 'active'
   limit 1;

  if v_patient.id is null then
    raise exception 'patient_unavailable';
  end if;

  if v_weight_kg is not null then
    update public.patients
       set weight_kg = round(v_weight_kg, 2),
           updated_at = now()
     where id = v_patient.id
     returning * into v_patient;
  end if;

  select *
    into v_queue_entry
    from public.waiting_queue_entries
   where workspace_id = p_workspace_id
     and encounter_id = v_encounter.id
     and queue_type = 'consultation'
   order by entered_at desc
   limit 1;

  if v_queue_entry.id is null then
    raise exception 'queue_entry_unavailable';
  end if;

  return jsonb_build_object(
    'encounter', jsonb_build_object(
      'id', v_encounter.id,
      'workspaceId', v_encounter.workspace_id,
      'patientId', v_encounter.patient_id,
      'guardianId', v_encounter.guardian_id,
      'appointmentId', v_encounter.appointment_id,
      'primaryVeterinarianId', v_encounter.primary_veterinarian_id,
      'encounterNo', v_encounter.encounter_no,
      'receptionType', v_encounter.reception_type,
      'department', v_encounter.department,
      'durationMinutes', v_encounter.duration_minutes,
      'chiefComplaint', v_encounter.chief_complaint,
      'visitPurpose', v_encounter.visit_purpose,
      'receptionMemo', v_encounter.reception_memo,
      'status', v_encounter.status,
      'checkedInAt', v_encounter.checked_in_at,
      'checkedInByUserId', v_encounter.checked_in_by_user_id,
      'createdAt', v_encounter.created_at,
      'updatedAt', v_encounter.updated_at
    ),
    'patient', jsonb_build_object(
      'id', v_patient.id,
      'patientNo', v_patient.patient_no,
      'workspaceId', v_patient.workspace_id,
      'name', v_patient.name,
      'species', v_patient.species,
      'breed', v_patient.breed,
      'birthDate', v_patient.birth_date,
      'estimatedAgeText', v_patient.estimated_age_text,
      'sex', v_patient.sex,
      'neutered', v_patient.neutered,
      'microchipNo', v_patient.microchip_no,
      'patientRegistrationNo', v_patient.patient_registration_no,
      'weightKg', v_patient.weight_kg,
      'specialNote', v_patient.special_note,
      'handlingCautionLocked', v_patient.handling_caution_locked,
      'status', v_patient.status,
      'createdAt', v_patient.created_at,
      'updatedAt', v_patient.updated_at
    ),
    'queueEntry', jsonb_build_object(
      'id', v_queue_entry.id,
      'workspaceId', v_queue_entry.workspace_id,
      'encounterId', v_queue_entry.encounter_id,
      'queueType', v_queue_entry.queue_type,
      'status', v_queue_entry.status,
      'priority', v_queue_entry.priority,
      'sortOrder', v_queue_entry.sort_order,
      'enteredAt', v_queue_entry.entered_at,
      'calledAt', v_queue_entry.called_at,
      'finishedAt', v_queue_entry.finished_at
    )
  );
end;
$function$;

-- ---------------------------------------------------------------------------
-- 8. The reception day calendar reports when a called visit was finished
-- ---------------------------------------------------------------------------

-- The app derives "finished" from chartCompletedAt. Both encounter objects
-- (appointment branch, walk-in branch) gain that one key; nothing else changes.

create or replace function private.clair_list_reception_day_calendar_records_base(
  p_workspace_id text,
  p_day date
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'private'
as $function$
declare
  v_day_start timestamptz := (p_day::text || ' 00:00:00 Asia/Seoul')::timestamptz;
  v_day_end timestamptz := ((p_day + 1)::text || ' 00:00:00 Asia/Seoul')::timestamptz;
  v_result jsonb;
begin
  if not private.clair_is_active_workspace_member(p_workspace_id) then
    raise exception 'workspace_membership_missing';
  end if;

  with appointment_records as (
    select
      a.scheduled_start_at as sort_at,
      jsonb_build_object(
        'appointment',
        jsonb_build_object(
          'id', a.id,
          'workspaceId', a.workspace_id,
          'patientId', a.patient_id,
          'guardianId', a.guardian_id,
          'assignedVeterinarianId', a.assigned_veterinarian_id,
          'scheduledStartAt', a.scheduled_start_at,
          'scheduledEndAt', a.scheduled_end_at,
          'visitPurpose', a.visit_purpose,
          'symptomNote', a.symptom_note,
          'status', a.status,
          'createdByUserId', a.created_by_user_id,
          'createdAt', a.created_at,
          'updatedAt', a.updated_at
        ),
        'patient',
        case
          when p.id is null then null
          else jsonb_build_object(
            'id', p.id,
            'workspaceId', p.workspace_id,
            'patientNo', p.patient_no,
            'name', p.name,
            'species', p.species,
            'breed', p.breed,
            'birthDate', p.birth_date,
            'estimatedAgeText', p.estimated_age_text,
            'sex', p.sex,
            'neutered', p.neutered,
            'microchipNo', p.microchip_no,
            'patientRegistrationNo', p.patient_registration_no,
            'weightKg', p.weight_kg,
            'allergyNote', p.allergy_note,
            'specialNote', p.special_note,
            'handlingCautionNote', p.handling_caution_note,
            'handlingCautionLocked', p.handling_caution_locked,
            'status', p.status,
            'createdAt', p.created_at,
            'updatedAt', p.updated_at
          )
        end,
        'primaryGuardian',
        case
          when g.id is null then null
          else jsonb_build_object(
            'id', g.id,
            'workspaceId', g.workspace_id,
            'name', g.name,
            'mobilePhone', g.mobile_phone,
            'phone', g.phone,
            'email', g.email,
            'birthDate', g.birth_date,
            'address', g.address,
            'occupation', g.occupation,
            'memo', g.memo,
            'createdAt', g.created_at,
            'updatedAt', g.updated_at
          )
        end,
        'encounter',
        case
          when e.id is null then null
          else jsonb_build_object(
            'id', e.id,
            'workspaceId', e.workspace_id,
            'patientId', e.patient_id,
            'guardianId', e.guardian_id,
            'appointmentId', e.appointment_id,
            'primaryVeterinarianId', e.primary_veterinarian_id,
            'encounterNo', e.encounter_no,
            'receptionType', e.reception_type,
            'department', e.department,
            'durationMinutes', e.duration_minutes,
            'chiefComplaint', e.chief_complaint,
            'visitPurpose', e.visit_purpose,
            'receptionMemo', e.reception_memo,
            'status', e.status,
            'checkedInAt', e.checked_in_at,
            'startedAt', e.started_at,
            'completedAt', e.completed_at,
            'chartCompletedAt', e.chart_completed_at,
            'createdAt', e.created_at,
            'updatedAt', e.updated_at
          )
        end,
        'queueEntry',
        case
          when q.id is null then null
          else jsonb_build_object(
            'id', q.id,
            'workspaceId', q.workspace_id,
            'encounterId', q.encounter_id,
            'queueType', q.queue_type,
            'status', q.status,
            'priority', q.priority,
            'sortOrder', q.sort_order,
            'enteredAt', q.entered_at,
            'calledAt', q.called_at,
            'finishedAt', q.finished_at
          )
        end
      ) as record
    from public.appointments a
    left join public.encounters e
      on e.workspace_id = a.workspace_id
      and e.appointment_id = a.id
      and e.status <> 'cancelled'
    left join public.patients p
      on p.workspace_id = a.workspace_id
      and p.id = a.patient_id
      and p.status <> 'deleted'
    left join public.guardians g
      on g.workspace_id = a.workspace_id
      and g.id = a.guardian_id
    left join public.waiting_queue_entries q
      on q.workspace_id = e.workspace_id
      and q.encounter_id = e.id
      and q.queue_type in ('consultation', 'billing')
      and q.status <> 'cancelled'
    where a.workspace_id = p_workspace_id
      and a.scheduled_start_at >= v_day_start
      and a.scheduled_start_at < v_day_end
      and a.status <> 'cancelled'
  ),
  walk_in_records as (
    select
      e.checked_in_at as sort_at,
      jsonb_build_object(
        'appointment', null,
        'encounter',
        jsonb_build_object(
          'id', e.id,
          'workspaceId', e.workspace_id,
          'patientId', e.patient_id,
          'guardianId', e.guardian_id,
          'appointmentId', e.appointment_id,
          'primaryVeterinarianId', e.primary_veterinarian_id,
          'encounterNo', e.encounter_no,
          'receptionType', e.reception_type,
          'department', e.department,
          'durationMinutes', e.duration_minutes,
          'chiefComplaint', e.chief_complaint,
          'visitPurpose', e.visit_purpose,
          'receptionMemo', e.reception_memo,
          'status', e.status,
          'checkedInAt', e.checked_in_at,
          'startedAt', e.started_at,
          'completedAt', e.completed_at,
          'chartCompletedAt', e.chart_completed_at,
          'createdAt', e.created_at,
          'updatedAt', e.updated_at
        ),
        'patient',
        case
          when p.id is null then null
          else jsonb_build_object(
            'id', p.id,
            'workspaceId', p.workspace_id,
            'patientNo', p.patient_no,
            'name', p.name,
            'species', p.species,
            'breed', p.breed,
            'birthDate', p.birth_date,
            'estimatedAgeText', p.estimated_age_text,
            'sex', p.sex,
            'neutered', p.neutered,
            'microchipNo', p.microchip_no,
            'patientRegistrationNo', p.patient_registration_no,
            'weightKg', p.weight_kg,
            'allergyNote', p.allergy_note,
            'specialNote', p.special_note,
            'handlingCautionNote', p.handling_caution_note,
            'handlingCautionLocked', p.handling_caution_locked,
            'status', p.status,
            'createdAt', p.created_at,
            'updatedAt', p.updated_at
          )
        end,
        'primaryGuardian',
        case
          when g.id is null then null
          else jsonb_build_object(
            'id', g.id,
            'workspaceId', g.workspace_id,
            'name', g.name,
            'mobilePhone', g.mobile_phone,
            'phone', g.phone,
            'email', g.email,
            'birthDate', g.birth_date,
            'address', g.address,
            'occupation', g.occupation,
            'memo', g.memo,
            'createdAt', g.created_at,
            'updatedAt', g.updated_at
          )
        end,
        'queueEntry',
        case
          when q.id is null then null
          else jsonb_build_object(
            'id', q.id,
            'workspaceId', q.workspace_id,
            'encounterId', q.encounter_id,
            'queueType', q.queue_type,
            'status', q.status,
            'priority', q.priority,
            'sortOrder', q.sort_order,
            'enteredAt', q.entered_at,
            'calledAt', q.called_at,
            'finishedAt', q.finished_at
          )
        end
      ) as record
    from public.encounters e
    left join public.patients p
      on p.workspace_id = e.workspace_id
      and p.id = e.patient_id
      and p.status <> 'deleted'
    left join public.guardians g
      on g.workspace_id = e.workspace_id
      and g.id = e.guardian_id
    left join public.waiting_queue_entries q
      on q.workspace_id = e.workspace_id
      and q.encounter_id = e.id
      and q.queue_type in ('consultation', 'billing')
      and q.status <> 'cancelled'
    where e.workspace_id = p_workspace_id
      and e.appointment_id is null
      and e.reception_type = 'walk_in'
      and e.status <> 'cancelled'
      and e.checked_in_at >= v_day_start
      and e.checked_in_at < v_day_end
  )
  select coalesce(jsonb_agg(record order by sort_at), '[]'::jsonb)
  into v_result
  from (
    select sort_at, record from appointment_records
    union all
    select sort_at, record from walk_in_records
  ) calendar_records;

  return v_result;
end;
$function$;

revoke all on function private.clair_list_reception_day_calendar_records_base(text, date)
  from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 9. The client no longer completes an encounter
-- ---------------------------------------------------------------------------

-- The function stays until the stage 4 cleanup.
revoke execute on function public.clair_complete_chart(text, text, uuid)
  from authenticated, anon;

-- ---------------------------------------------------------------------------
-- 10. Data transition (draft section 11.3): definition only
-- ---------------------------------------------------------------------------

create table private.chart_lifecycle_transition_log (
  id bigint generated always as identity primary key,
  workspace_id text not null,
  encounter_id uuid not null,
  chart_id uuid,
  queue_entry_id uuid,
  change text not null,
  previous jsonb not null,
  -- The values the transition left. A restore puts `previous` back only while
  -- the row still holds these values.
  applied jsonb not null,
  changed_at timestamptz not null default now()
);

alter table private.chart_lifecycle_transition_log enable row level security;

revoke all on table private.chart_lifecycle_transition_log
  from public, anon, authenticated, service_role;

comment on table private.chart_lifecycle_transition_log is
  'CHART-PR-043 stage 2A: every row the lifecycle transition changed, with its previous and applied values.';

create function private.clair_apply_chart_lifecycle_transition()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := pg_catalog.now();
  v_encounter public.encounters%rowtype;
  v_after public.encounters%rowtype;
  v_chart public.soap_notes%rowtype;
  v_closed_encounter_ids uuid[] := array[]::uuid[];
  v_paid_encounter_ids uuid[] := array[]::uuid[];
  v_queue_before jsonb;
  v_changed integer;
  v_charts_completed integer := 0;
  v_encounters_normalized integer := 0;
  v_encounters_projected integer := 0;
  v_queue_entries_changed integer := 0;
  v_chart_completion_changed integer := 0;
begin
  -- A. Closed encounters: complete their in-progress charts, then normalize
  --    the encounter. `ordered` was an open state, so its charts stay as they are.
  for v_encounter in
    select e.*
    from public.encounters e
    where e.status in ('ordered', 'ready_for_billing', 'completed')
    order by e.workspace_id, e.id
    for update
  loop
    if v_encounter.status in ('ready_for_billing', 'completed') then
      for v_chart in
        select s.*
        from public.soap_notes s
        where s.workspace_id = v_encounter.workspace_id
          and s.encounter_id = v_encounter.id
          and s.status in ('draft', 'autosaved')
        order by s.id
        for update
      loop
        update public.soap_notes s
        set status = 'signed', signed_at = v_now
        where s.id = v_chart.id;

        insert into private.chart_lifecycle_transition_log
          (workspace_id, encounter_id, chart_id, change, previous, applied)
        values (
          v_chart.workspace_id, v_chart.encounter_id, v_chart.id, 'chart_completed',
          pg_catalog.jsonb_build_object(
            'status', v_chart.status,
            'signed_at', v_chart.signed_at,
            'updated_at', v_chart.updated_at
          ),
          pg_catalog.jsonb_build_object('status', 'signed', 'signed_at', v_now)
        );
        v_charts_completed := v_charts_completed + 1;
      end loop;

      v_closed_encounter_ids := v_closed_encounter_ids || v_encounter.id;
      if v_encounter.status = 'completed' then
        v_paid_encounter_ids := v_paid_encounter_ids || v_encounter.id;
      end if;
    end if;

    update public.encounters e
    set status = 'in_consultation'
    where e.id = v_encounter.id;

    insert into private.chart_lifecycle_transition_log
      (workspace_id, encounter_id, change, previous, applied)
    values (
      v_encounter.workspace_id, v_encounter.id, 'encounter_status_normalized',
      pg_catalog.jsonb_build_object(
        'status', v_encounter.status,
        'chart_completed_at', v_encounter.chart_completed_at,
        'chart_completed_by_user_id', v_encounter.chart_completed_by_user_id,
        'updated_at', v_encounter.updated_at
      ),
      pg_catalog.jsonb_build_object('status', 'in_consultation')
    );
    v_encounters_normalized := v_encounters_normalized + 1;
  end loop;

  -- B. Every called encounter: project chart state onto the consultation
  --    entry and chart_completed_at, and log what changed.
  for v_encounter in
    select e.*
    from public.encounters e
    where e.status = 'in_consultation'
    order by e.workspace_id, e.id
    for update
  loop
    select coalesce(pg_catalog.jsonb_object_agg(q.id::text, pg_catalog.jsonb_build_object(
        'status', q.status, 'finished_at', q.finished_at)), '{}'::jsonb)
      into v_queue_before
    from public.waiting_queue_entries q
    where q.workspace_id = v_encounter.workspace_id
      and q.encounter_id = v_encounter.id
      and q.queue_type in ('consultation', 'billing');

    perform private.clair_sync_consultation_chart_progress(
      v_encounter.workspace_id, v_encounter.id, null
    );

    if v_encounter.id = any (v_closed_encounter_ids) then
      -- A visit that was closed before the transition is finished for the
      -- readers: no chart of it is in progress, with or without a chart.
      update public.waiting_queue_entries q
      set status = 'done',
          finished_at = coalesce(q.finished_at, v_encounter.completed_at, v_now)
      where q.workspace_id = v_encounter.workspace_id
        and q.encounter_id = v_encounter.id
        and q.status in ('waiting', 'called', 'in_progress')
        and (
          q.queue_type = 'consultation'
          -- The reception queue hid a paid visit by its `completed` status.
          -- Its leftover billing handoff entry would now show as 수납대기.
          or (q.queue_type = 'billing' and v_encounter.id = any (v_paid_encounter_ids))
        );

      update public.encounters e
      set chart_completed_at = coalesce(
            v_encounter.chart_completed_at, v_encounter.completed_at, v_now)
      where e.id = v_encounter.id
        and e.chart_completed_at is distinct from coalesce(
            v_encounter.chart_completed_at, v_encounter.completed_at, v_now);
    end if;

    insert into private.chart_lifecycle_transition_log
      (workspace_id, encounter_id, queue_entry_id, change, previous, applied)
    select q.workspace_id, q.encounter_id, q.id, 'queue_entry_projected',
      v_queue_before -> q.id::text,
      pg_catalog.jsonb_build_object('status', q.status, 'finished_at', q.finished_at)
    from public.waiting_queue_entries q
    where q.workspace_id = v_encounter.workspace_id
      and q.encounter_id = v_encounter.id
      and q.queue_type in ('consultation', 'billing')
      and (v_queue_before -> q.id::text) is distinct from pg_catalog.jsonb_build_object(
        'status', q.status, 'finished_at', q.finished_at)
    order by q.id;
    get diagnostics v_changed = row_count;
    v_queue_entries_changed := v_queue_entries_changed + v_changed;

    select e.* into v_after from public.encounters e where e.id = v_encounter.id;
    if v_after.chart_completed_at is distinct from v_encounter.chart_completed_at
       or v_after.chart_completed_by_user_id is distinct from v_encounter.chart_completed_by_user_id then
      insert into private.chart_lifecycle_transition_log
        (workspace_id, encounter_id, change, previous, applied)
      values (
        v_encounter.workspace_id, v_encounter.id, 'encounter_chart_completion_projected',
        pg_catalog.jsonb_build_object(
          'chart_completed_at', v_encounter.chart_completed_at,
          'chart_completed_by_user_id', v_encounter.chart_completed_by_user_id
        ),
        -- The status is part of the applied state: a visit that left
        -- `in_consultation` afterwards is not restored.
        pg_catalog.jsonb_build_object(
          'status', v_after.status,
          'chart_completed_at', v_after.chart_completed_at,
          'chart_completed_by_user_id', v_after.chart_completed_by_user_id
        )
      );
      v_chart_completion_changed := v_chart_completion_changed + 1;
    end if;

    v_encounters_projected := v_encounters_projected + 1;
  end loop;

  return pg_catalog.jsonb_build_object(
    'chartsCompleted', v_charts_completed,
    'encountersNormalized', v_encounters_normalized,
    'encountersProjected', v_encounters_projected,
    'queueEntriesChanged', v_queue_entries_changed,
    'encounterChartCompletionChanged', v_chart_completion_changed
  );
end;
$$;

revoke all on function private.clair_apply_chart_lifecycle_transition()
  from public, anon, authenticated, service_role;

comment on function private.clair_apply_chart_lifecycle_transition() is
  'CHART-PR-043 stage 2A: idempotent, logged normalization of closed encounters to chart-state projection.';
