-- CHART-PR-043 stage 2B: a completed chart is read-only until it is reopened.
--
-- Draft sections 4.1-4.3. Stage 2A made chart state drive the consultation
-- projection; this migration makes chart state the lock for the content.
--
-- 1. Chart revisions get a kind: amendment (the old path), reopen, late_edit.
-- 2. private helpers: the revision snapshot, the once-a-day late-edit revision,
--    and the completed-chart refusal for order writers.
-- 3. public.clair_reopen_encounter_chart: an authorized user reopens a completed
--    chart with a reason; the completed content is kept as a revision.
-- 4. SOAP save: a completed chart is refused (`signed_chart_read_only`); the
--    amendment path ends. A save that changes the content after the chart's
--    creation day keeps the content from before it, once per day.
-- 5. Diagnosis save: the same late-edit revision.
-- 6. Vet-side order confirm and execution changes are refused on a completed chart.
-- 7. The billing summary no longer offers orders of a completed chart.
-- 8. public.clair_list_chart_revisions reads a chart's revisions.
-- 9. The legacy order action base, which confirms and bills with no chart check
--    and has no caller, is closed to app roles.
--
-- There is no data transition. Every replaced body is the hosted definition
-- (after stage 2A) plus the marked change.
-- Restore script: supabase/snippets/chart-pr-043_stage2b_restore.sql.

-- ---------------------------------------------------------------------------
-- 1. Revision kind
-- ---------------------------------------------------------------------------

alter table public.soap_note_revisions
  add column kind text not null default 'amendment',
  add constraint soap_note_revisions_kind_check
    check (kind in ('amendment', 'reopen', 'late_edit'));

comment on column public.soap_note_revisions.kind is
  'amendment: completed chart edited with a reason (before CHART-PR-043 stage 2B). reopen: completed content kept when the chart was reopened. late_edit: content kept before the first edit of a day after the chart''s creation day.';

-- ---------------------------------------------------------------------------
-- 2. Private helpers
-- ---------------------------------------------------------------------------

-- The chart row as stored, plus the chart's diagnosis assessments in the order
-- public.clair_get_chart_diagnosis_assessments returns them.
create function private.clair_chart_revision_snapshot(
  p_workspace_id text,
  p_chart_id uuid
)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select pg_catalog.to_jsonb(note) || pg_catalog.jsonb_build_object(
    'diagnosis_assessments',
    coalesce((
      select pg_catalog.jsonb_agg(
        assessment.assessment_snapshot
        order by
          coalesce((assessment.assessment_snapshot->>'sortOrder')::integer, 0),
          assessment.diagnosis_id
      )
      from public.chart_diagnosis_assessments assessment
      where assessment.workspace_id = note.workspace_id
        and assessment.encounter_id = note.encounter_id
        and assessment.chart_id = note.id
    ), '[]'::jsonb)
  )
  from public.soap_notes note
  where note.workspace_id = p_workspace_id
    and note.id = p_chart_id;
$$;

revoke all on function private.clair_chart_revision_snapshot(text, uuid)
  from public, anon, authenticated, service_role;

-- Draft 4.3. Called by a chart writer that locked the chart row, when its save
-- changes the chart content. Same-day edits keep overwriting. A writer that
-- has already changed the chart passes the snapshot it took before the change.
create function private.clair_keep_chart_late_edit_revision(
  p_workspace_id text,
  p_chart_id uuid,
  p_actor_user_id uuid,
  p_snapshot jsonb default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_note public.soap_notes;
  v_today date := (pg_catalog.now() at time zone 'Asia/Seoul')::date;
begin
  select note.*
    into v_note
  from public.soap_notes note
  where note.workspace_id = p_workspace_id
    and note.id = p_chart_id;

  if v_note.id is null
    or v_note.status not in ('draft', 'autosaved')
    or v_today <= (v_note.created_at at time zone 'Asia/Seoul')::date
  then
    return;
  end if;

  -- One revision a day. A reopen of the same day already kept the content
  -- from before today's first edit.
  if exists (
    select 1
    from public.soap_note_revisions revision
    where revision.workspace_id = p_workspace_id
      and revision.soap_note_id = p_chart_id
      and revision.kind in ('late_edit', 'reopen')
      and (revision.created_at at time zone 'Asia/Seoul')::date = v_today
  ) then
    return;
  end if;

  insert into public.soap_note_revisions(
    workspace_id, soap_note_id, revision_no, changed_by_user_id, change_reason, snapshot, kind
  )
  select
    p_workspace_id,
    p_chart_id,
    coalesce(max(revision.revision_no), 0) + 1,
    p_actor_user_id,
    null,
    coalesce(p_snapshot, private.clair_chart_revision_snapshot(p_workspace_id, p_chart_id)),
    'late_edit'
  from public.soap_note_revisions revision
  where revision.workspace_id = p_workspace_id
    and revision.soap_note_id = p_chart_id;
end;
$$;

revoke all on function private.clair_keep_chart_late_edit_revision(text, uuid, uuid, jsonb)
  from public, anon, authenticated, service_role;

-- Draft 4.1. Called after the order guard, which already checked the caller,
-- the encounter and that the chart exists.
create function private.clair_require_order_chart_in_progress(
  p_workspace_id text,
  p_chart_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (
    select 1
    from public.soap_notes note
    where note.workspace_id = p_workspace_id
      and note.id = p_chart_id
      and note.status in ('signed', 'amended')
  ) then
    raise exception 'signed_chart_read_only';
  end if;
end;
$$;

revoke all on function private.clair_require_order_chart_in_progress(text, uuid)
  from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 3. Reopen a completed chart
-- ---------------------------------------------------------------------------

create function public.clair_reopen_encounter_chart(
  p_workspace_id text,
  p_actor_user_id text,
  p_encounter_id uuid,
  p_chart_id uuid,
  p_reason text,
  p_expected_updated_at timestamp with time zone,
  p_request_id text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_note public.soap_notes;
  v_audit jsonb;
  v_reason text := pg_catalog.btrim(coalesce(p_reason, ''));
begin
  -- Caller is the actor, an active member with chart:update, and the visit is called.
  perform private.clair_require_chart_encounter(p_workspace_id, p_encounter_id, p_actor_user_id);

  select * into v_note from public.soap_notes where workspace_id = p_workspace_id
    and encounter_id = p_encounter_id and id = p_chart_id and status <> 'voided' for update;
  if not found then raise exception 'chart_unavailable'; end if;
  if v_note.status in ('draft', 'autosaved') then
    return private.clair_chart_note_json(v_note) || pg_catalog.jsonb_build_object('idempotentReplay', true);
  end if;

  -- Draft 4.2: 주치의, the chart's 진료의, a hospital administrator, or 병원장.
  if not (
    auth.uid() is not distinct from v_note.author_user_id
    or exists (
      select 1
      from public.encounters encounter
      where encounter.workspace_id = p_workspace_id
        and encounter.id = p_encounter_id
        and encounter.primary_veterinarian_id = auth.uid()
    )
    or private.clair_is_workspace_admin(p_workspace_id)
    or exists (
      select 1
      from public.user_memberships membership
      where membership.workspace_id = p_workspace_id
        and membership.user_id = auth.uid()
        and membership.status = 'active'
        and (
          membership.roles @> array['hospital_admin']::text[]
          or exists (
            select 1
            from public.workspace_membership_job_position_assignments assignment
            join public.workspace_job_positions position
              on position.id = assignment.job_position_id
             and position.workspace_id = assignment.workspace_id
            where assignment.workspace_id = membership.workspace_id
              and assignment.membership_id = membership.id
              and position.position_key = 'hospital_director'
              and position.is_active
          )
        )
    )
  ) then
    raise exception 'chart_reopen_not_allowed' using errcode = '42501';
  end if;

  if p_expected_updated_at is null or v_note.updated_at is distinct from p_expected_updated_at then
    raise exception 'soap_note_conflict';
  end if;
  if v_reason = '' or pg_catalog.char_length(v_reason) > 2000 then
    raise exception 'reopen_reason_required';
  end if;

  insert into public.soap_note_revisions(
    workspace_id, soap_note_id, revision_no, changed_by_user_id, change_reason, snapshot, kind
  )
  select
    p_workspace_id,
    p_chart_id,
    coalesce(max(revision.revision_no), 0) + 1,
    auth.uid(),
    v_reason,
    private.clair_chart_revision_snapshot(p_workspace_id, p_chart_id),
    'reopen'
  from public.soap_note_revisions revision
  where revision.workspace_id = p_workspace_id
    and revision.soap_note_id = p_chart_id;

  update public.soap_notes set status = 'autosaved', signed_at = null,
    updated_at = pg_catalog.clock_timestamp()
    where workspace_id = p_workspace_id and id = p_chart_id returning * into v_note;

  -- A chart in progress opens the visit again for the readers.
  perform private.clair_sync_consultation_chart_progress(p_workspace_id, p_encounter_id, auth.uid());
  v_audit := private.clair_record_chart_audit(p_workspace_id, p_encounter_id, p_chart_id, 'reopened', p_request_id);
  return private.clair_chart_note_json(v_note) || v_audit;
end;
$$;

revoke all on function public.clair_reopen_encounter_chart(text, text, uuid, uuid, text, timestamp with time zone, text)
  from public, anon, service_role;
grant execute on function public.clair_reopen_encounter_chart(text, text, uuid, uuid, text, timestamp with time zone, text)
  to authenticated;

comment on function public.clair_reopen_encounter_chart(text, text, uuid, uuid, text, timestamp with time zone, text) is
  'Reopens a completed chart for 주치의, the chart''s 진료의, a hospital administrator or 병원장. Keeps the completed content as a `reopen` revision.';

-- ---------------------------------------------------------------------------
-- 4. SOAP save: the amendment path ends, late edits keep a revision
-- ---------------------------------------------------------------------------

create or replace function public.clair_save_chart_soap_note_v4_capability_base(
  p_workspace_id text,
  p_actor_user_id text,
  p_encounter_id uuid,
  p_chart_id uuid,
  p_note jsonb,
  p_expected_updated_at timestamp with time zone default null::timestamp with time zone,
  p_mode text default 'autosave'::text,
  p_request_id text default null::text,
  p_amendment_reason text default null::text
)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_actor_user_id uuid := nullif(p_actor_user_id, '')::uuid;
  v_actor_membership_id uuid;
  v_assessment text;
  v_audit_event jsonb;
  v_document jsonb := p_note->'blockDocument';
  v_encounter_status text;
  v_existing_id uuid;
  v_existing_status text;
  v_existing_schema_version smallint;
  v_existing_updated_at timestamptz;
  v_has_document boolean := p_note ? 'blockDocument';
  v_now timestamptz := pg_catalog.clock_timestamp();
  v_note_row jsonb;
  v_objective text;
  v_plan text;
  v_schema_version smallint;
  v_status text := case when p_mode = 'manual_save' then 'draft' else 'autosaved' end;
  v_storage_document jsonb;
  v_subjective text;
  v_top_level_block_count integer;
begin
  perform private.clair_require_chart_encounter(p_workspace_id, p_encounter_id, p_actor_user_id);
  if p_mode is null or p_mode not in ('autosave', 'manual_save') then
    raise exception 'invalid_save_mode';
  end if;
  if not private.clair_is_active_workspace_member(p_workspace_id) then
    raise exception 'workspace_membership_missing' using errcode = '42501';
  end if;
  if auth.uid() is null
    or v_actor_user_id is null
    or v_actor_user_id is distinct from auth.uid()
  then
    raise exception 'actor_mismatch' using errcode = '42501';
  end if;
  if not private.clair_current_user_has_workspace_permission(p_workspace_id, 'chart:update') then
    raise exception 'permission_missing' using errcode = '42501';
  end if;

  select m.id
    into v_actor_membership_id
  from public.user_memberships m
  where m.workspace_id = p_workspace_id
    and m.user_id = v_actor_user_id
    and m.status = 'active'
  order by m.created_at
  limit 1;
  if v_actor_membership_id is null then
    raise exception 'workspace_membership_missing' using errcode = '42501';
  end if;

  select e.status
    into v_encounter_status
  from public.encounters e
  where e.workspace_id = p_workspace_id
    and e.id = p_encounter_id
    and e.status <> 'cancelled';
  if v_encounter_status is null then
    raise exception 'encounter_unavailable';
  end if;
  if v_encounter_status not in ('in_consultation', 'ordered') then
    raise exception 'stale_status';
  end if;

  if not v_has_document then
    raise exception 'block_document_required';
  end if;
  if not private.clair_soap_document_is_valid(v_document) then
    raise exception 'invalid_soap_document';
  end if;

  v_schema_version := (v_document->>'schemaVersion')::smallint;
  v_storage_document := case
    when v_schema_version = 2 then v_document->'scopes'
    else v_document->'blocks'
  end;
  v_subjective := private.clair_soap_document_field_v2(v_document, 'subjective');
  v_objective := private.clair_soap_document_field_v2(v_document, 'objective');
  v_assessment := private.clair_soap_document_field_v2(v_document, 'assessment');
  v_plan := private.clair_soap_document_field_v2(v_document, 'plan');

  if pg_catalog.char_length(v_subjective) > 10000
    or pg_catalog.char_length(v_objective) > 10000
    or pg_catalog.char_length(v_assessment) > 10000
    or pg_catalog.char_length(v_plan) > 10000
  then
    raise exception 'invalid_soap_document';
  end if;
  if private.clair_soap_trim_boundary_whitespace(p_note->>'subjective') is distinct from v_subjective
    or private.clair_soap_trim_boundary_whitespace(p_note->>'objective') is distinct from v_objective
    or private.clair_soap_trim_boundary_whitespace(p_note->>'assessment') is distinct from v_assessment
    or private.clair_soap_trim_boundary_whitespace(p_note->>'plan') is distinct from v_plan
  then
    raise exception 'soap_document_projection_mismatch';
  end if;

  select s.id, s.updated_at, s.block_document_schema_version, s.status
    into v_existing_id, v_existing_updated_at, v_existing_schema_version, v_existing_status
  from public.soap_notes s
  where s.workspace_id = p_workspace_id
    and s.encounter_id = p_encounter_id
    and s.status <> 'voided'
    and s.id = p_chart_id
  order by s.updated_at desc
  limit 1
  for update;

  if v_existing_id is not null
    and p_expected_updated_at is not null
    and v_existing_updated_at is distinct from p_expected_updated_at
  then
    raise exception 'soap_note_conflict';
  end if;
  if v_existing_id is not null and p_expected_updated_at is null then
    raise exception 'soap_note_conflict';
  end if;
  if v_existing_id is null and p_expected_updated_at is not null then
    raise exception 'soap_note_conflict';
  end if;
  if v_existing_schema_version = 2 and v_schema_version <> 2 then
    raise exception 'soap_client_upgrade_required';
  end if;

  if v_existing_id is null then raise exception 'chart_unavailable'; end if;
  -- CHART-PR-043: a completed chart changes only after a reopen
  -- (public.clair_reopen_encounter_chart). The amendment path is closed,
  -- whatever the mode or reason.
  if v_existing_status in ('signed', 'amended') then
    raise exception 'signed_chart_read_only';
  end if;
  -- CHART-PR-043: a save that changes the content after the chart's creation
  -- day keeps the content from before it, once per day. A save that only
  -- repeats the stored content (or only moves draft <-> autosaved) keeps nothing.
  if exists (
    select 1
    from public.soap_notes s
    where s.workspace_id = p_workspace_id
      and s.id = v_existing_id
      and (
        s.subjective is distinct from nullif(v_subjective, '')
        or s.objective is distinct from nullif(v_objective, '')
        or s.assessment is distinct from nullif(v_assessment, '')
        or s.plan is distinct from nullif(v_plan, '')
        or s.block_document is distinct from v_storage_document
        or s.block_document_schema_version is distinct from v_schema_version
      )
  ) then
    perform private.clair_keep_chart_late_edit_revision(p_workspace_id, v_existing_id, v_actor_user_id);
  end if;
    update public.soap_notes
    set
      subjective = nullif(v_subjective, ''),
      objective = nullif(v_objective, ''),
      assessment = nullif(v_assessment, ''),
      plan = nullif(v_plan, ''),
      block_document = v_storage_document,
      block_document_schema_version = v_schema_version,
      status = v_status,
      autosaved_at = case when p_mode = 'autosave' then v_now else autosaved_at end,
      updated_at = v_now
    where id = v_existing_id
      and workspace_id = p_workspace_id;

  select pg_catalog.jsonb_strip_nulls(pg_catalog.jsonb_build_object(
    'id', s.id::text,
    'encounterId', s.encounter_id::text,
    'authorUserId', s.author_user_id::text,
    'authorDisplayName', (select display_name from public.users where id = s.author_user_id),
    'subjective', s.subjective,
    'objective', s.objective,
    'assessment', s.assessment,
    'plan', s.plan,
    'blockDocument', case
      when s.block_document_schema_version = 2 then pg_catalog.jsonb_build_object(
        'schemaVersion', 2,
        'scopes', s.block_document
      )
      else pg_catalog.jsonb_build_object(
        'schemaVersion', 1,
        'blocks', s.block_document
      )
    end,
    'status', s.status,
    'autosavedAt', s.autosaved_at,
    'signedAt', s.signed_at,
    'clinicalAt', s.clinical_at,
    'createdAt', s.created_at,
    'updatedAt', s.updated_at
  ))
    into v_note_row
  from public.soap_notes s
  where s.workspace_id = p_workspace_id
    and s.id = v_existing_id;

  if v_schema_version = 2 then
    select coalesce(pg_catalog.sum(pg_catalog.jsonb_array_length(scope.value->'blocks')), 0)::integer
      into v_top_level_block_count
    from pg_catalog.jsonb_array_elements(v_document->'scopes') scope(value);
  else
    v_top_level_block_count := pg_catalog.jsonb_array_length(v_document->'blocks');
  end if;

  v_audit_event := public.clair_append_audit_event(
    p_id => 'chart-soap-save-' || extensions.gen_random_uuid()::text,
    p_workspace_id => p_workspace_id,
    p_actor_user_id => v_actor_user_id,
    p_actor_membership_id => v_actor_membership_id,
    p_event_type => 'chart.soap_saved',
    p_target_type => 'soap_note',
    p_target_id => v_existing_id::text,
    p_encounter_id => p_encounter_id,
    p_request_id => nullif(pg_catalog.btrim(coalesce(p_request_id, '')), ''),
    p_after_snapshot => pg_catalog.jsonb_build_object(
      'mode', p_mode,
      'noteStatus', v_status,
      'updatedAt', v_now,
      'documentSchemaVersion', v_schema_version,
      'scopeCount', case
        when v_schema_version = 2 then pg_catalog.jsonb_array_length(v_document->'scopes')
        else 1
      end,
      'topLevelBlockCount', v_top_level_block_count
    ),
    p_metadata => pg_catalog.jsonb_build_object(
      'source', 'chart-soap-note-database-transaction'
    ),
    p_occurred_at => v_now
  );

  return v_note_row || pg_catalog.jsonb_build_object(
    'auditHandledBy', 'database_transaction',
    'auditRecorded', true,
    'auditEventId', v_audit_event->>'id'
  );
end;
$function$;

revoke all on function public.clair_save_chart_soap_note_v4_capability_base(text, text, uuid, uuid, jsonb, timestamp with time zone, text, text, text)
  from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 5. Diagnosis save: late edits keep a revision
-- ---------------------------------------------------------------------------

create or replace function public.clair_save_chart_diagnoses_v2(
  p_workspace_id text,
  p_actor_user_id text,
  p_encounter_id uuid,
  p_chart_id uuid,
  p_diagnoses jsonb,
  p_expected_version text,
  p_assessed_diagnosis_ids uuid[] default null::uuid[]
)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_status text;
  v_rows jsonb;
  v_result jsonb;
  v_before jsonb;
  v_after jsonb;
  v_note public.soap_notes;
  v_member uuid;
  v_assessment_input jsonb;
  v_assessment_ids uuid[];
  v_actor_user_id uuid := nullif(p_actor_user_id, '')::uuid;
  v_now timestamptz := pg_catalog.clock_timestamp();
  v_input jsonb;
  v_existing_state jsonb := '{}'::jsonb;
  v_patient_id uuid;
  v_guardian_id uuid;
  v_before_diagnoses_audit jsonb;
  v_after_diagnoses_audit jsonb;
  v_revision_snapshot jsonb;
begin
  perform private.clair_require_chart_encounter(
    p_workspace_id,
    p_encounter_id,
    p_actor_user_id
  );

  select status
  into v_status
  from public.soap_notes
  where workspace_id = p_workspace_id
    and encounter_id = p_encounter_id
    and id = p_chart_id
    and status <> 'voided'
  for update;

  if v_status is null then
    raise exception 'chart_unavailable';
  end if;
  if v_status not in ('draft', 'autosaved') then
    raise exception 'signed_chart_read_only';
  end if;
  if p_expected_version is distinct from
    private.clair_chart_diagnoses_version(
      p_workspace_id,
      p_encounter_id,
      p_chart_id
    )
  then
    raise exception 'diagnoses_conflict';
  end if;
  -- CHART-PR-043: the chart content before this save, for a late-edit revision.
  v_revision_snapshot := private.clair_chart_revision_snapshot(p_workspace_id, p_chart_id);
  if pg_catalog.jsonb_typeof(coalesce(p_diagnoses, '[]'::jsonb)) <> 'array' then
    raise exception 'invalid_diagnosis_rows' using errcode = '22023';
  end if;
  if pg_catalog.jsonb_array_length(coalesce(p_diagnoses, '[]'::jsonb)) > 30 then
    raise exception 'too_many_diagnosis_rows' using errcode = '22023';
  end if;

  -- Validate only the selected chart's rows. Other charts can take the
  -- encounter above 30 diagnoses without consuming this chart's own limit.
  for v_input in
    select value
    from pg_catalog.jsonb_array_elements(coalesce(p_diagnoses, '[]'::jsonb)) rows(value)
  loop
    if pg_catalog.jsonb_typeof(v_input) <> 'object'
      or exists (
        select 1
        from pg_catalog.jsonb_object_keys(v_input) key
        where key not in (
          'id',
          'diagnosisCatalogId',
          'diagnosisText',
          'diagnosisType',
          'isClosed',
          'isPrimary',
          'sortOrder'
        )
      )
    then
      raise exception 'invalid_diagnosis_row_contract' using errcode = '22023';
    end if;
    if coalesce(nullif(v_input->>'diagnosisType', ''), 'suspected') not in (
      'suspected',
      'confirmed',
      'differential'
    ) then
      raise exception 'invalid_diagnosis_type' using errcode = '22023';
    end if;
    if nullif(v_input->>'diagnosisCatalogId', '') is null
      and (
        pg_catalog.length(pg_catalog.btrim(coalesce(v_input->>'diagnosisText', ''))) < 1
        or pg_catalog.length(pg_catalog.btrim(coalesce(v_input->>'diagnosisText', ''))) > 500
      )
    then
      raise exception 'invalid_free_text_diagnosis' using errcode = '22023';
    end if;
    if nullif(v_input->>'id', '') is not null and exists (
      select 1
      from public.diagnoses existing
      where existing.id = (v_input->>'id')::uuid
        and (
          existing.workspace_id <> p_workspace_id
          or existing.encounter_id <> p_encounter_id
        )
    ) then
      raise exception 'diagnosis_id_outside_target_encounter' using errcode = '42501';
    end if;
  end loop;

  if exists (
    select 1
    from (
      select value->>'id' as id
      from pg_catalog.jsonb_array_elements(coalesce(p_diagnoses, '[]'::jsonb)) rows(value)
      where nullif(value->>'id', '') is not null
      group by value->>'id'
      having count(*) > 1
    ) duplicates
  ) then
    raise exception 'duplicate_diagnosis_id' using errcode = '23505';
  end if;
  if exists (
    select 1
    from (
      select value->>'diagnosisCatalogId' as catalog_id
      from pg_catalog.jsonb_array_elements(coalesce(p_diagnoses, '[]'::jsonb)) rows(value)
      where nullif(value->>'diagnosisCatalogId', '') is not null
      group by value->>'diagnosisCatalogId'
      having count(*) > 1
    ) duplicates
  ) then
    raise exception 'duplicate_diagnosis_catalog_id' using errcode = '23505';
  end if;

  select patient_id, guardian_id
  into v_patient_id, v_guardian_id
  from public.encounters
  where workspace_id = p_workspace_id
    and id = p_encounter_id;

  -- Serialize catalog availability with the adopter before validating, then
  -- lock the encounter diagnosis identities before assigning reused IDs.
  perform catalog.id
  from public.diagnosis_catalog catalog
  join (
    select distinct (value->>'diagnosisCatalogId')::uuid as id
    from pg_catalog.jsonb_array_elements(coalesce(p_diagnoses, '[]'::jsonb)) rows(value)
    where nullif(value->>'diagnosisCatalogId', '') is not null
  ) requested on requested.id = catalog.id
  where catalog.workspace_id = p_workspace_id
  order by catalog.id
  for update of catalog;

  perform 1
  from public.diagnoses
  where workspace_id = p_workspace_id
    and encounter_id = p_encounter_id
  for update;

  -- Assign identity before merging so a chart-local addition can be selected
  -- for its snapshot without guessing from text or timestamps. Reuse the
  -- encounter's stable identity when the same catalog diagnosis already
  -- exists; only a genuinely new diagnosis receives a new UUID.
  select coalesce(
    pg_catalog.jsonb_agg(
      case
        when nullif(input.value->>'id', '') is null then
          input.value || pg_catalog.jsonb_build_object(
            'id', coalesce(existing.id, extensions.gen_random_uuid())
          )
        else input.value
      end
      order by input.ordinality
    ),
    '[]'::jsonb
  )
  into v_assessment_input
  from pg_catalog.jsonb_array_elements(coalesce(p_diagnoses, '[]'::jsonb))
    with ordinality input(value, ordinality)
  left join public.diagnoses existing
    on existing.workspace_id = p_workspace_id
    and existing.encounter_id = p_encounter_id
    and existing.diagnosis_catalog_id =
      nullif(input.value->>'diagnosisCatalogId', '')::uuid;

  if exists (
    select 1
    from pg_catalog.jsonb_array_elements(v_assessment_input) rows(value)
    where nullif(value->>'diagnosisCatalogId', '') is not null
      and not exists (
        select 1
        from public.diagnosis_catalog catalog
        where catalog.id = (rows.value->>'diagnosisCatalogId')::uuid
          and catalog.workspace_id = p_workspace_id
          and catalog.is_active
          and catalog.availability_state = 'active'
      )
      and not exists (
        select 1
        from public.diagnoses existing
        where existing.workspace_id = p_workspace_id
          and existing.encounter_id = p_encounter_id
          and existing.id = nullif(rows.value->>'id', '')::uuid
          and existing.diagnosis_catalog_id =
            (rows.value->>'diagnosisCatalogId')::uuid
      )
  ) then
    raise exception 'diagnosis_catalog_item_unavailable' using errcode = '23503';
  end if;

  if exists (
    select 1
    from pg_catalog.jsonb_array_elements(v_assessment_input) rows(value)
    join public.diagnoses existing
      on existing.workspace_id = p_workspace_id
      and existing.encounter_id = p_encounter_id
      and existing.id = nullif(rows.value->>'id', '')::uuid
    where existing.diagnosis_catalog_id is distinct from
      nullif(rows.value->>'diagnosisCatalogId', '')::uuid
  ) then
    raise exception 'diagnosis_catalog_identity_immutable' using errcode = '23514';
  end if;

  select coalesce(
    pg_catalog.jsonb_object_agg(
      id::text,
      pg_catalog.jsonb_build_object(
        'catalogId', diagnosis_catalog_id,
        'catalogRevision', diagnosis_catalog_revision,
        'snapshot', diagnosis_snapshot,
        'closedAt', closed_at,
        'closedByUserId', closed_by_user_id,
        'createdAt', created_at,
        'createdByUserId', created_by_user_id
      )
    ),
    '{}'::jsonb
  )
  into v_existing_state
  from public.diagnoses
  where workspace_id = p_workspace_id
    and encounter_id = p_encounter_id;

  select pg_catalog.jsonb_build_object(
    'count', count(*),
    'rows', coalesce(
      pg_catalog.jsonb_agg(
        pg_catalog.jsonb_build_object(
          'id', id,
          'catalogId', diagnosis_catalog_id,
          'catalogRevision', diagnosis_catalog_revision,
          'diagnosisMode', case
            when diagnosis_catalog_id is null then 'free_text'
            else 'catalog'
          end,
          'diagnosisTextFingerprint', pg_catalog.encode(
            extensions.digest(coalesce(diagnosis_text, ''), 'sha256'),
            'hex'
          ),
          'diagnosisType', diagnosis_type,
          'isClosed', closed_at is not null,
          'retiredAt', retired_at,
          'isPrimary', is_primary,
          'sortOrder', sort_order
        )
        order by sort_order, id
      ),
      '[]'::jsonb
    )
  )
  into v_before_diagnoses_audit
  from public.diagnoses
  where workspace_id = p_workspace_id
    and encounter_id = p_encounter_id;

  -- Only selected-chart input rows are written. Existing rows absent from this
  -- input keep their updater, timestamps, closure state and retirement state.
  insert into public.diagnoses(
    id,
    workspace_id,
    encounter_id,
    diagnosis_catalog_id,
    diagnosis_catalog_revision,
    diagnosis_snapshot,
    diagnosis_text,
    diagnosis_type,
    closed_at,
    closed_by_user_id,
    is_primary,
    sort_order,
    created_by_user_id,
    updated_by_user_id,
    created_at,
    updated_at
  )
  select
    (input.value->>'id')::uuid,
    p_workspace_id,
    p_encounter_id,
    catalog.id,
    case
      when catalog.id is not null
        and v_existing_state -> (input.value->>'id') ->> 'catalogId' = catalog.id::text
      then (v_existing_state -> (input.value->>'id') ->> 'catalogRevision')::integer
      else catalog.catalog_revision
    end,
    case
      when catalog.id is null then null
      when v_existing_state -> (input.value->>'id') ->> 'catalogId' = catalog.id::text
      then v_existing_state -> (input.value->>'id') -> 'snapshot'
      else pg_catalog.jsonb_build_object(
        'catalogId', catalog.id,
        'catalogRevision', catalog.catalog_revision,
        'sourceMasterRevision', catalog.last_applied_revision,
        'diagnosisName', catalog.name,
        'systemId', catalog.system_master_record_id,
        'systemLabel', catalog.system_name,
        'diseaseGroupId', catalog.disease_group_master_record_id,
        'diseaseGroupLabel', catalog.disease_group_name,
        'sourceMasterRecordId', catalog.source_master_record_id
      )
    end,
    case
      when catalog.id is null then pg_catalog.btrim(input.value->>'diagnosisText')
      when v_existing_state -> (input.value->>'id') ->> 'catalogId' = catalog.id::text
      then coalesce(
        v_existing_state -> (input.value->>'id') -> 'snapshot' ->> 'diagnosisName',
        catalog.name
      )
      else catalog.name
    end,
    coalesce(nullif(input.value->>'diagnosisType', ''), 'suspected'),
    case
      when coalesce((input.value->>'isClosed')::boolean, false)
      then coalesce(
        nullif(v_existing_state -> (input.value->>'id') ->> 'closedAt', '')::timestamptz,
        v_now
      )
      else null
    end,
    case
      when coalesce((input.value->>'isClosed')::boolean, false)
      then coalesce(
        nullif(v_existing_state -> (input.value->>'id') ->> 'closedByUserId', '')::uuid,
        v_actor_user_id
      )
      else null
    end,
    coalesce((input.value->>'isPrimary')::boolean, false),
    input.ordinality::integer - 1,
    coalesce(
      nullif(v_existing_state -> (input.value->>'id') ->> 'createdByUserId', '')::uuid,
      v_actor_user_id
    ),
    v_actor_user_id,
    coalesce(
      nullif(v_existing_state -> (input.value->>'id') ->> 'createdAt', '')::timestamptz,
      v_now
    ),
    v_now
  from pg_catalog.jsonb_array_elements(v_assessment_input)
    with ordinality input(value, ordinality)
  left join public.diagnosis_catalog catalog
    on catalog.id = nullif(input.value->>'diagnosisCatalogId', '')::uuid
    and catalog.workspace_id = p_workspace_id
    and (
      (catalog.is_active and catalog.availability_state = 'active')
      or v_existing_state -> (input.value->>'id') ->> 'catalogId' = catalog.id::text
    )
  on conflict (id) do update set
    diagnosis_text = excluded.diagnosis_text,
    diagnosis_type = excluded.diagnosis_type,
    closed_at = excluded.closed_at,
    closed_by_user_id = excluded.closed_by_user_id,
    is_primary = excluded.is_primary,
    sort_order = excluded.sort_order,
    updated_by_user_id = excluded.updated_by_user_id,
    updated_at = excluded.updated_at,
    retired_at = null
  where public.diagnoses.workspace_id = p_workspace_id
    and public.diagnoses.encounter_id = p_encounter_id;

  update public.encounters
  set updated_at = v_now
  where workspace_id = p_workspace_id
    and id = p_encounter_id
    and status <> 'cancelled';

  select pg_catalog.jsonb_build_object(
    'count', count(*),
    'rows', coalesce(
      pg_catalog.jsonb_agg(
        pg_catalog.jsonb_build_object(
          'id', id,
          'catalogId', diagnosis_catalog_id,
          'catalogRevision', diagnosis_catalog_revision,
          'diagnosisMode', case
            when diagnosis_catalog_id is null then 'free_text'
            else 'catalog'
          end,
          'diagnosisTextFingerprint', pg_catalog.encode(
            extensions.digest(coalesce(diagnosis_text, ''), 'sha256'),
            'hex'
          ),
          'diagnosisType', diagnosis_type,
          'isClosed', closed_at is not null,
          'retiredAt', retired_at,
          'isPrimary', is_primary,
          'sortOrder', sort_order
        )
        order by sort_order, id
      ),
      '[]'::jsonb
    )
  )
  into v_after_diagnoses_audit
  from public.diagnoses
  where workspace_id = p_workspace_id
    and encounter_id = p_encounter_id;

  select id
  into v_member
  from public.user_memberships
  where workspace_id = p_workspace_id
    and user_id = v_actor_user_id
    and status = 'active'
  order by created_at
  limit 1;

  insert into public.audit_events(
    id,
    workspace_id,
    actor_user_id,
    actor_membership_id,
    event_type,
    target_type,
    target_id,
    encounter_id,
    patient_id,
    guardian_id,
    before_snapshot,
    after_snapshot,
    metadata,
    occurred_at,
    created_at
  ) values (
    'audit_rpc_diagnosis_' || pg_catalog.substr(
      pg_catalog.encode(
        extensions.digest(
          p_workspace_id || ':' || p_encounter_id::text || ':' || v_now::text || ':' ||
            extensions.gen_random_uuid()::text,
          'sha256'
        ),
        'hex'
      ),
      1,
      24
    ),
    p_workspace_id,
    v_actor_user_id,
    v_member,
    'diagnosis.changed',
    'encounter_diagnoses',
    p_encounter_id::text,
    p_encounter_id,
    v_patient_id,
    v_guardian_id,
    v_before_diagnoses_audit,
    v_after_diagnoses_audit,
    pg_catalog.jsonb_build_object('rpc', 'clair_save_chart_diagnoses'),
    v_now,
    v_now
  );

  select public.clair_get_chart_diagnoses(p_workspace_id, p_encounter_id)
  into v_rows;

  if p_assessed_diagnosis_ids is null then
    select coalesce(
      pg_catalog.array_agg((input.value->>'id')::uuid order by input.ordinality),
      array[]::uuid[]
    )
    into v_assessment_ids
    from pg_catalog.jsonb_array_elements(v_assessment_input)
      with ordinality input(value, ordinality);
  else
    v_assessment_ids := p_assessed_diagnosis_ids;
  end if;

  if exists (
    select 1
    from pg_catalog.unnest(v_assessment_ids) selected(id)
    where not exists (
      select 1
      from public.diagnoses diagnosis
      where diagnosis.workspace_id = p_workspace_id
        and diagnosis.encounter_id = p_encounter_id
        and diagnosis.id = selected.id
        and diagnosis.retired_at is null
    )
  ) then
    raise exception 'diagnosis_id_outside_target_encounter';
  end if;

  select coalesce(
    pg_catalog.jsonb_agg(
      assessment.assessment_snapshot
      order by
        coalesce((assessment.assessment_snapshot->>'sortOrder')::integer, 0),
        assessment.diagnosis_id
    ),
    '[]'::jsonb
  )
  into v_before
  from public.chart_diagnosis_assessments assessment
  where assessment.workspace_id = p_workspace_id
    and assessment.encounter_id = p_encounter_id
    and assessment.chart_id = p_chart_id;

  delete from public.chart_diagnosis_assessments
  where workspace_id = p_workspace_id
    and encounter_id = p_encounter_id
    and chart_id = p_chart_id;

  insert into public.chart_diagnosis_assessments(
    workspace_id,
    encounter_id,
    chart_id,
    diagnosis_id,
    assessment_snapshot,
    assessed_by_user_id
  )
  select
    p_workspace_id,
    p_encounter_id,
    p_chart_id,
    (saved.value->>'id')::uuid,
    saved.value || pg_catalog.jsonb_build_object(
      'sortOrder', coalesce(input_row.ordinality::integer - 1,
        (saved.value->>'sortOrder')::integer)
    ),
    auth.uid()
  from pg_catalog.jsonb_array_elements(v_rows) saved(value)
  left join lateral (
    select input.ordinality
    from pg_catalog.jsonb_array_elements(v_assessment_input)
      with ordinality input(value, ordinality)
    where input.value->>'id' = saved.value->>'id'
    limit 1
  ) input_row on true
  where (saved.value->>'id')::uuid = any(v_assessment_ids);

  select coalesce(
    pg_catalog.jsonb_agg(
      assessment.assessment_snapshot
      order by
        coalesce((assessment.assessment_snapshot->>'sortOrder')::integer, 0),
        assessment.diagnosis_id
    ),
    '[]'::jsonb
  )
  into v_after
  from public.chart_diagnosis_assessments assessment
  where assessment.workspace_id = p_workspace_id
    and assessment.encounter_id = p_encounter_id
    and assessment.chart_id = p_chart_id;

  -- CHART-PR-043: a save that changes the chart's diagnoses after the chart's
  -- creation day keeps the content from before it, once per day. The save
  -- stamps updatedAt and updatedByUserId on every row, so they do not count.
  if (
    select pg_catalog.jsonb_agg(item.value - 'updatedAt' - 'updatedByUserId' order by item.ordinality)
    from pg_catalog.jsonb_array_elements(v_before) with ordinality item(value, ordinality)
  ) is distinct from (
    select pg_catalog.jsonb_agg(item.value - 'updatedAt' - 'updatedByUserId' order by item.ordinality)
    from pg_catalog.jsonb_array_elements(v_after) with ordinality item(value, ordinality)
  ) then
    perform private.clair_keep_chart_late_edit_revision(
      p_workspace_id, p_chart_id, v_actor_user_id, v_revision_snapshot
    );
  end if;

  update public.soap_notes
  set diagnosis_assessment_revision = diagnosis_assessment_revision +
        case when v_before is distinct from v_after then 1 else 0 end,
      updated_at = pg_catalog.clock_timestamp()
  where workspace_id = p_workspace_id
    and encounter_id = p_encounter_id
    and id = p_chart_id
  returning * into v_note;

  select pg_catalog.jsonb_build_object(
    'diagnoses', v_rows,
    'assessments', coalesce(
      pg_catalog.jsonb_agg(
        assessment.assessment_snapshot
        order by
          coalesce((assessment.assessment_snapshot->>'sortOrder')::integer, 0),
          assessment.diagnosis_id
      ),
      '[]'::jsonb
    ),
    'chart', private.clair_chart_note_json(v_note),
    'version', private.clair_chart_diagnoses_version(
      p_workspace_id,
      p_encounter_id,
      p_chart_id
    )
  )
  into v_result
  from public.chart_diagnosis_assessments assessment
  where assessment.workspace_id = p_workspace_id
    and assessment.encounter_id = p_encounter_id
    and assessment.chart_id = p_chart_id;

  perform public.clair_append_audit_event(
    p_id => 'chart-assessment-' || extensions.gen_random_uuid()::text,
    p_workspace_id => p_workspace_id,
    p_actor_user_id => auth.uid(),
    p_actor_membership_id => v_member,
    p_event_type => 'diagnosis.changed',
    p_target_type => 'soap_note',
    p_target_id => p_chart_id::text,
    p_encounter_id => p_encounter_id,
    p_before_snapshot => pg_catalog.jsonb_build_object(
      'chartId', p_chart_id,
      'assessments', v_before
    ),
    p_after_snapshot => pg_catalog.jsonb_build_object(
      'chartId', p_chart_id,
      'assessments', v_result->'assessments'
    ),
    p_metadata => pg_catalog.jsonb_build_object(
      'source', 'chart-diagnosis-assessment'
    ),
    p_occurred_at => pg_catalog.clock_timestamp()
  );

  return v_result;
end;
$function$;

revoke all on function public.clair_save_chart_diagnoses_v2(text, text, uuid, uuid, jsonb, text, uuid[])
  from public, anon, service_role;
grant execute on function public.clair_save_chart_diagnoses_v2(text, text, uuid, uuid, jsonb, text, uuid[])
  to authenticated;

-- ---------------------------------------------------------------------------
-- 6. A completed chart's orders are read-only for the vet-side writers
-- ---------------------------------------------------------------------------

-- Permission and encounter checks are unchanged (the non-editable order
-- guard). Fulfillment-side execution functions are not touched.
-- public.clair_edit_confirmed_order reaches a clinical change only through
-- clair_mutate_chart_order_execution_for_chart, so it follows this rule.

create or replace function public.clair_confirm_chart_order_candidates_for_chart(
  p_workspace_id text,
  p_actor_user_id uuid,
  p_encounter_id uuid,
  p_chart_id uuid,
  p_selected_root_order_ids uuid[],
  p_expected_draft_etag text,
  p_idempotency_key text
)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
begin
  perform private.clair_require_order_chart(p_workspace_id,p_actor_user_id::text,p_encounter_id,p_chart_id,false);
  -- CHART-PR-043: a completed chart's orders are read-only.
  perform private.clair_require_order_chart_in_progress(p_workspace_id,p_chart_id);
  if exists(select 1 from pg_catalog.unnest(p_selected_root_order_ids) selected(id)
    where not exists(select 1 from public.orders o where o.workspace_id = p_workspace_id
      and o.encounter_id = p_encounter_id and o.id = selected.id and o.origin_chart_id = p_chart_id)) then
    raise exception 'order_chart_mismatch'; end if;
  return public.clair_confirm_chart_order_candidates_origin_base(p_workspace_id,p_actor_user_id,p_encounter_id,
    p_selected_root_order_ids,p_expected_draft_etag,p_idempotency_key);
end;
$function$;

revoke all on function public.clair_confirm_chart_order_candidates_for_chart(text, uuid, uuid, uuid, uuid[], text, text)
  from public, anon, service_role;
grant execute on function public.clair_confirm_chart_order_candidates_for_chart(text, uuid, uuid, uuid, uuid[], text, text)
  to authenticated;

create or replace function public.clair_confirm_chart_order_candidates_with_actual_for_chart(
  p_workspace_id text,
  p_actor_user_id uuid,
  p_encounter_id uuid,
  p_chart_id uuid,
  p_selected_root_order_ids uuid[],
  p_expected_draft_etag text,
  p_idempotency_key text,
  p_actual_records jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare v_result jsonb; v_previous text := pg_catalog.current_setting('clair.order_confirm_chart_id',true);
begin
  perform private.clair_require_order_chart(p_workspace_id,p_actor_user_id::text,p_encounter_id,p_chart_id,false);
  -- CHART-PR-043: a completed chart's orders are read-only.
  perform private.clair_require_order_chart_in_progress(p_workspace_id,p_chart_id);
  perform pg_catalog.set_config('clair.order_confirm_chart_id',p_chart_id::text,true);
  v_result := public.clair_confirm_chart_order_candidates_with_actual(p_workspace_id,p_actor_user_id,p_encounter_id,
    p_selected_root_order_ids,p_expected_draft_etag,p_idempotency_key,p_actual_records);
  perform pg_catalog.set_config('clair.order_confirm_chart_id',coalesce(v_previous,''),true);
  return v_result;
exception when others then
  perform pg_catalog.set_config('clair.order_confirm_chart_id',coalesce(v_previous,''),true);
  raise;
end;
$function$;

revoke all on function public.clair_confirm_chart_order_candidates_with_actual_for_chart(text, uuid, uuid, uuid, uuid[], text, text, jsonb)
  from public, anon, service_role;
grant execute on function public.clair_confirm_chart_order_candidates_with_actual_for_chart(text, uuid, uuid, uuid, uuid[], text, text, jsonb)
  to authenticated;

create or replace function public.clair_mutate_chart_order_execution_for_chart(
  p_workspace_id text,
  p_actor_user_id uuid,
  p_chart_id uuid,
  p_order_id uuid,
  p_action text,
  p_reason text,
  p_expected_revision_no integer,
  p_changes jsonb,
  p_idempotency_key text
)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_encounter_id uuid;
  v_result jsonb;
  v_summary jsonb;
begin
  select encounter_id into v_encounter_id from public.orders where workspace_id = p_workspace_id
    and id = p_order_id and origin_chart_id = p_chart_id;
  if v_encounter_id is null then raise exception 'order_chart_mismatch'; end if;
  perform private.clair_require_order_chart(p_workspace_id,p_actor_user_id::text,v_encounter_id,p_chart_id,false);
  -- CHART-PR-043: a completed chart's orders are read-only.
  perform private.clair_require_order_chart_in_progress(p_workspace_id,p_chart_id);
  v_result := public.clair_mutate_chart_order_execution_origin_base(p_workspace_id,p_actor_user_id,p_order_id,
    p_action,p_reason,p_expected_revision_no,p_changes,p_idempotency_key);
  v_summary := private.clair_get_chart_order_billing_summary_internal(p_workspace_id,v_encounter_id);
  perform private.clair_broadcast_chart_billing_summary_changed(
    p_workspace_id,v_encounter_id,v_summary->>'etag',txid_current()::text
  );
  return v_result || jsonb_build_object('billingSummary',v_summary);
end;
$function$;

revoke all on function public.clair_mutate_chart_order_execution_for_chart(text, uuid, uuid, uuid, text, text, integer, jsonb, text)
  from public, anon, service_role;
grant execute on function public.clair_mutate_chart_order_execution_for_chart(text, uuid, uuid, uuid, text, text, integer, jsonb, text)
  to authenticated;

-- ---------------------------------------------------------------------------
-- 7. Billing requests skip a completed chart
-- ---------------------------------------------------------------------------

-- The four requestable fields change together (orderCounts.requestable,
-- amounts.requestableTotal, requestableOrderIds, unfinishedOrders). The request
-- functions already refuse an id outside requestableOrderIds with
-- `billing_selection_unavailable`.

create or replace function private.clair_get_chart_order_billing_summary_internal(
  p_workspace_id text,
  p_encounter_id uuid
)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public', 'private', 'extensions', 'pg_temp'
as $function$
declare
  v_now timestamptz := now();
  v_invoice_id uuid;
  v_counts jsonb;
  v_amounts jsonb;
  v_requestable_ids jsonb;
  v_unfinished jsonb;
  v_context jsonb;
  v_payload jsonb;
  v_etag text;
  v_completed_chart_ids uuid[];
begin
  if not exists (
    select 1 from public.encounters e
    where e.workspace_id = p_workspace_id
      and e.id = p_encounter_id
      and e.status <> 'cancelled'
  ) then
    raise exception 'encounter_unavailable';
  end if;

  -- CHART-PR-043: an order written in a completed chart is not requestable
  -- until the chart is reopened. An order with no origin chart is unaffected.
  select coalesce(array_agg(s.id), array[]::uuid[])
  into v_completed_chart_ids
  from public.soap_notes s
  where s.workspace_id = p_workspace_id
    and s.encounter_id = p_encounter_id
    and s.status in ('signed', 'amended');

  select jsonb_build_object(
    'encounter', jsonb_build_object(
      'id', e.id,
      'patientId', e.patient_id,
      'guardianId', e.guardian_id,
      'encounterNo', e.encounter_no,
      'status', e.status,
      'createdAt', e.created_at,
      'updatedAt', e.updated_at
    ),
    'patient', jsonb_build_object(
      'id', p.id,
      'patientNo', p.patient_no,
      'name', p.name,
      'species', p.species,
      'breed', p.breed,
      'sex', p.sex,
      'status', p.status,
      'createdAt', p.created_at,
      'updatedAt', p.updated_at
    ),
    'guardian', case when g.id is null then null else jsonb_build_object(
      'id', g.id,
      'name', g.name,
      'createdAt', g.created_at,
      'updatedAt', g.updated_at
    ) end
  ) into v_context
  from public.encounters e
  join public.patients p on p.workspace_id = e.workspace_id and p.id = e.patient_id
  left join public.guardians g on g.workspace_id = e.workspace_id and g.id = e.guardian_id
  where e.workspace_id = p_workspace_id and e.id = p_encounter_id;

  select i.id into v_invoice_id
  from public.invoices i
  where i.workspace_id = p_workspace_id
    and i.encounter_id = p_encounter_id
    and i.status <> 'voided'
  order by case i.status when 'draft' then 0 when 'issued' then 1 else 2 end,
           i.created_at desc, i.id
  limit 1;

  select jsonb_build_object(
    'total', count(*) filter (where o.status <> 'cancelled'),
    'confirmed', count(*) filter (
      where o.status <> 'cancelled'
        and o.order_confirmation_status in ('confirmed','billed')
    ),
    'draft', count(*) filter (
      where o.status <> 'cancelled'
        and o.order_confirmation_status in ('draft','pending')
    ),
    'recheck', count(*) filter (where o.status = 're_requested'),
    'requested', count(*) filter (
      where o.status <> 'cancelled'
        and o.billing_candidate_status = 'invoice_linked'
    ),
    'requestable', (
      select count(*)
      from public.order_billing_candidates c
      join public.orders bo
        on bo.workspace_id = c.workspace_id and bo.id = c.order_id
      where c.workspace_id = p_workspace_id
        and c.encounter_id = p_encounter_id
        and c.status = 'candidate_created'
        and bo.status <> 'cancelled'
        and bo.order_confirmation_status = 'confirmed'
        and bo.invoice_line_id is null
        and (bo.origin_chart_id is null or bo.origin_chart_id <> all (v_completed_chart_ids))
    ),
    'cancelled', count(*) filter (where o.status = 'cancelled')
  ) into v_counts
  from public.orders o
  where o.workspace_id = p_workspace_id
    and o.encounter_id = p_encounter_id
    and coalesce(o.row_depth, 0) = 0;

  with billable as (
    select
      o.id,
      o.order_confirmation_status,
      case
        when o.order_confirmation_status = 'confirmed'
          then coalesce(c.amount, o.line_total_snapshot)
        when o.order_confirmation_status = 'billed'
          then coalesce(il.line_total, c.amount, o.line_total_snapshot)
        else o.line_total_snapshot
      end effective_amount
    from public.orders o
    left join public.order_billing_candidates c
      on c.workspace_id = o.workspace_id
     and c.order_id = o.id
     and c.status <> 'cancelled'
    left join public.invoice_lines il
      on il.workspace_id = o.workspace_id
     and il.id = o.invoice_line_id
    where o.workspace_id = p_workspace_id
      and o.encounter_id = p_encounter_id
      and o.row_type in ('individual','set_child','set')
      and (
        o.row_type <> 'set'
        or o.applied_price_snapshot ->> 'billedAs' = 'set_parent'
      )
      and o.status <> 'cancelled'
      and o.billing_eligible
      and o.billing_reflection_enabled
      and o.line_total_snapshot > 0
  ), invoice_totals as (
    select
      coalesce(sum(i.discount_amount), 0) discount,
      coalesce(sum(i.tax_amount), 0) tax,
      coalesce(sum(i.total_amount), 0) total
    from public.invoices i
    where i.workspace_id = p_workspace_id
      and i.encounter_id = p_encounter_id
      and i.status <> 'voided'
  ), paid_totals as (
    select coalesce(sum(p.amount), 0) paid
    from public.payments p
    join public.invoices i on i.workspace_id = p.workspace_id and i.id = p.invoice_id
    where p.workspace_id = p_workspace_id
      and i.encounter_id = p_encounter_id
      and i.status <> 'voided'
      and p.status = 'approved'
  ), surcharge_totals as (
    select coalesce(sum(a.amount), 0) surcharge
    from public.invoice_adjustments a
    join public.invoices i on i.workspace_id = a.workspace_id and i.id = a.invoice_id
    where a.workspace_id = p_workspace_id
      and i.encounter_id = p_encounter_id
      and i.status <> 'voided'
      and a.adjustment_type = 'surcharge'
  ), requestable as (
    select coalesce(sum(c.amount), 0) amount
    from public.order_billing_candidates c
    join public.orders o on o.workspace_id = c.workspace_id and o.id = c.order_id
    where c.workspace_id = p_workspace_id
      and c.encounter_id = p_encounter_id
      and c.status = 'candidate_created'
      and o.status <> 'cancelled'
      and o.order_confirmation_status = 'confirmed'
      and o.invoice_line_id is null
      and (o.origin_chart_id is null or o.origin_chart_id <> all (v_completed_chart_ids))
  )
  select jsonb_build_object(
    'gross', coalesce(sum(b.effective_amount), 0),
    'confirmed', coalesce(sum(b.effective_amount) filter (
      where b.order_confirmation_status in ('confirmed','billed')
    ), 0),
    'draft', coalesce(sum(b.effective_amount) filter (
      where b.order_confirmation_status in ('draft','pending')
    ), 0),
    'discount', it.discount,
    'surcharge', st.surcharge,
    'tax', it.tax,
    'paid', pt.paid,
    'outstanding', greatest(it.total + st.surcharge - pt.paid, 0),
    'estimatedTotal', greatest(
      coalesce(sum(b.effective_amount), 0) - it.discount + st.surcharge + it.tax,
      0
    ),
    'requestableTotal', r.amount
  ) into v_amounts
  from billable b
  cross join invoice_totals it
  cross join paid_totals pt
  cross join surcharge_totals st
  cross join requestable r
  group by it.discount, it.tax, it.total, pt.paid, st.surcharge, r.amount;

  select coalesce(jsonb_agg(c.order_id::text order by c.created_at, c.order_id), '[]'::jsonb)
  into v_requestable_ids
  from public.order_billing_candidates c
  join public.orders o on o.workspace_id = c.workspace_id and o.id = c.order_id
  where c.workspace_id = p_workspace_id
    and c.encounter_id = p_encounter_id
    and c.status = 'candidate_created'
    and o.status <> 'cancelled'
    and o.order_confirmation_status = 'confirmed'
    and o.invoice_line_id is null
    and (o.origin_chart_id is null or o.origin_chart_id <> all (v_completed_chart_ids));

  select coalesce(jsonb_agg(jsonb_build_object(
    'orderId', c.order_id,
    'name', c.billing_name_snapshot,
    'status', t.status
  ) order by c.created_at, c.order_id), '[]'::jsonb)
  into v_unfinished
  from public.order_billing_candidates c
  join public.orders o
    on o.workspace_id = c.workspace_id
   and o.id = c.order_id
  join lateral (
    select latest.*
    from public.order_tasks latest
    where latest.workspace_id = c.workspace_id
      and latest.order_id = c.order_id
      and latest.task_role in ('execution','aggregate')
    order by latest.attempt_no desc, latest.created_at desc, latest.id desc
    limit 1
  ) t on true
  where c.workspace_id = p_workspace_id
    and c.encounter_id = p_encounter_id
    and c.status = 'candidate_created'
    and o.status <> 'cancelled'
    and o.order_confirmation_status = 'confirmed'
    and o.invoice_line_id is null
    and (o.origin_chart_id is null or o.origin_chart_id <> all (v_completed_chart_ids))
    and t.status not in ('complete','cancelled');

  v_payload := jsonb_build_object(
    'workspaceId', p_workspace_id,
    'encounterId', p_encounter_id,
    'currency', 'KRW',
    'context', v_context,
    'invoiceId', v_invoice_id,
    'orderCounts', coalesce(v_counts, '{}'::jsonb),
    'amounts', coalesce(v_amounts, jsonb_build_object(
      'gross', 0, 'confirmed', 0, 'draft', 0, 'discount', 0,
      'surcharge', 0, 'tax', 0, 'paid', 0, 'outstanding', 0,
      'estimatedTotal', 0, 'requestableTotal', 0
    )),
    'requestableOrderIds', v_requestable_ids,
    'unfinishedOrders', v_unfinished
  );
  v_etag := '"' || encode(digest(v_payload::text, 'sha256'), 'hex') || '"';
  return v_payload || jsonb_build_object('etag', v_etag, 'generatedAt', v_now);
end
$function$;

revoke all on function private.clair_get_chart_order_billing_summary_internal(text, uuid)
  from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 8. Revision reader
-- ---------------------------------------------------------------------------

create function public.clair_list_chart_revisions(
  p_workspace_id text,
  p_encounter_id uuid,
  p_chart_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Active member with chart:view; the encounter exists and is not cancelled.
  perform private.clair_require_chart_encounter(p_workspace_id, p_encounter_id, auth.uid()::text, false);
  if not exists (
    select 1 from public.soap_notes note
    where note.workspace_id = p_workspace_id
      and note.encounter_id = p_encounter_id
      and note.id = p_chart_id
      and note.status <> 'voided'
  ) then
    raise exception 'chart_unavailable';
  end if;

  return coalesce((
    select pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'id', revision.id,
        'revisionNo', revision.revision_no,
        'kind', revision.kind,
        'reason', revision.change_reason,
        'changedByUserId', revision.changed_by_user_id,
        'changedByDisplayName', (select display_name from public.users where id = revision.changed_by_user_id),
        'createdAt', revision.created_at,
        'snapshot', revision.snapshot
      )
      order by revision.revision_no desc, revision.created_at desc, revision.id desc
    )
    from public.soap_note_revisions revision
    where revision.workspace_id = p_workspace_id
      and revision.soap_note_id = p_chart_id
  ), '[]'::jsonb);
end;
$$;

revoke all on function public.clair_list_chart_revisions(text, uuid, uuid)
  from public, anon, service_role;
grant execute on function public.clair_list_chart_revisions(text, uuid, uuid)
  to authenticated;

comment on function public.clair_list_chart_revisions(text, uuid, uuid) is
  'Chart revisions, newest first, for members with chart:view. `snapshot` is the stored chart row (snake_case columns) plus `diagnosis_assessments`.';

-- ---------------------------------------------------------------------------
-- 9. The legacy order action base is closed to app roles
-- ---------------------------------------------------------------------------

-- It confirms and bills any order of an encounter with no chart check. Its
-- guarded wrapper, public.clair_save_chart_order_action, is not granted to app
-- roles, and no function calls this base. The function itself stays.
revoke execute on function public.clair_save_chart_order_action_a3_base(text, uuid, uuid, text, uuid[])
  from authenticated, anon;
