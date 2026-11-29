-- Diagnosis catalog expansion: the diagnosis publisher and workspace adopter
-- no longer require the exact 6/6/12 pilot shape, and a published diagnosis
-- release is adopted by every allowlisted workspace in the same transaction.
-- Structural guards (system -> disease group parent, disease-group-only links,
-- exactly one primary link per diagnosis, manifest integrity, workspace
-- allowlist, privileges) are unchanged.

create or replace function private.clair_adopt_diagnosis_release_to_allowlisted_workspaces(
  p_release_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_workspace_id text;
  v_results jsonb := '[]'::jsonb;
begin
  for v_workspace_id in
    select workspace.id
    from public.workspaces workspace
    where workspace.id in (
      'workspace-clinical-master-pilot-v1',
      'workspace-clair-cheongdam',
      'clair-demo'
    )
    order by workspace.id
  loop
    v_results := v_results || pg_catalog.jsonb_build_array(
      private.clair_adopt_diagnosis_release_to_workspace(v_workspace_id, p_release_id)
    );
  end loop;
  return v_results;
end;
$$;

revoke all on function private.clair_adopt_diagnosis_release_to_allowlisted_workspaces(uuid)
  from public, anon, authenticated, service_role;

comment on function private.clair_adopt_diagnosis_release_to_allowlisted_workspaces(uuid) is
  'Adopts one published diagnosis release into every existing allowlisted workspace catalog.';

CREATE OR REPLACE FUNCTION private.clair_adopt_diagnosis_release_to_workspace(p_workspace_id text, p_release_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_release master.master_releases%rowtype;
  v_row record;
  v_classification record;
  v_catalog_id uuid;
  v_customization_state text;
  v_existing_fingerprint text;
  v_projection jsonb;
  v_fingerprint text;
  v_adopted integer := 0;
  v_before_count integer;
  v_after_count integer;
  v_before_fingerprint text;
  v_after_fingerprint text;
begin
  if p_workspace_id not in (
    'workspace-clinical-master-pilot-v1',
    'workspace-clair-cheongdam',
    'clair-demo'
  ) then
    raise exception 'diagnosis_catalog_workspace_not_allowlisted' using errcode = '42501';
  end if;
  if not exists (select 1 from public.workspaces where id = p_workspace_id) then
    raise exception 'diagnosis_catalog_workspace_missing' using errcode = '23503';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('clinical_master_phase_1a_1_publication', 0));
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('clinical_master_phase_1a1_publication', 0));
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('clinical_master_diagnosis_workspace_adoption:' || p_workspace_id, 0)
  );
  select * into v_release from master.master_releases where id = p_release_id and status = 'published';
  if not found or not exists (
    select 1 from private.clinical_master_diagnosis_release_payloads where release_id = p_release_id
  ) then
    raise exception 'diagnosis_catalog_release_unavailable' using errcode = '22023';
  end if;
  if (select count(*) from private.clinical_master_release_payload_owner_manifest
        where release_id = p_release_id) <> v_release.record_count
    or (select count(*) from private.clinical_master_release_payload_owner_manifest
        where release_id = p_release_id and record_type = 'diagnosis') < 1
    or exists (
      select 1
      from private.clinical_master_release_payload_owner_manifest manifest
      left join master.master_record_versions version
        on version.master_record_id = manifest.master_record_id
       and version.revision = manifest.effective_revision
      where manifest.release_id = p_release_id
        and (
          not manifest.included
          or manifest.content_sha256 is distinct from
            private.clinical_master_payload_manifest_content_sha256(
              manifest.master_record_id,
              manifest.master_key,
              manifest.record_type,
              manifest.included,
              manifest.effective_revision,
              manifest.base_content,
              manifest.relation_content
            )
          or version.snapshot is null
          or (version.snapshot - 'revision') is distinct from
            (manifest.base_content || manifest.relation_content)
        )
    ) then
    raise exception 'diagnosis_catalog_release_manifest_invalid' using errcode = '23503';
  end if;

  perform 1
  from public.diagnosis_catalog
  where workspace_id = p_workspace_id
  order by id
  for update;
  select count(*), private.clinical_master_sha256(coalesce(pg_catalog.jsonb_agg(
    pg_catalog.jsonb_build_object(
      'id', id, 'sourceMasterRecordId', source_master_record_id,
      'sourceRevision', master_revision, 'catalogRevision', catalog_revision, 'availability', availability_state,
      'customization', customization_state, 'merge', merge_state,
      'sourceFingerprint', source_projection_fingerprint
    ) order by id
  ), '[]'::jsonb))
  into v_before_count, v_before_fingerprint
  from public.diagnosis_catalog where workspace_id = p_workspace_id;

  for v_row in
    select
      diagnosis_manifest.master_record_id as diagnosis_id,
      diagnosis_manifest.master_key,
      diagnosis_manifest.effective_revision as current_revision,
      version.snapshot,
      diagnosis_manifest.relation_content,
      coalesce((
        select name.value->>'name'
        from pg_catalog.jsonb_array_elements(diagnosis_manifest.base_content->'names') name(value)
        where name.value->>'languageCode' = 'ko'
          and name.value->>'nameKind' = 'preferred'
        order by coalesce((name.value->>'sortOrder')::integer, 0), name.value->>'name'
        limit 1
      ), diagnosis_manifest.master_key) as diagnosis_name,
      coalesce((
        select pg_catalog.array_agg(name.value->>'name'
          order by coalesce((name.value->>'sortOrder')::integer, 0), name.value->>'name')
        from pg_catalog.jsonb_array_elements(diagnosis_manifest.base_content->'names') name(value)
        where name.value->>'nameKind' <> 'preferred'
          and coalesce((name.value->>'searchable')::boolean, true)
      ), '{}'::text[]) as synonyms,
      disease_group_manifest.master_record_id as disease_group_id,
      coalesce((
        select name.value->>'name'
        from pg_catalog.jsonb_array_elements(disease_group_manifest.base_content->'names') name(value)
        where name.value->>'languageCode' = 'ko'
          and name.value->>'nameKind' = 'preferred'
        order by coalesce((name.value->>'sortOrder')::integer, 0), name.value->>'name'
        limit 1
      ), disease_group_manifest.master_key) as disease_group_name,
      system_manifest.master_record_id as system_id,
      coalesce((
        select name.value->>'name'
        from pg_catalog.jsonb_array_elements(system_manifest.base_content->'names') name(value)
        where name.value->>'languageCode' = 'ko'
          and name.value->>'nameKind' = 'preferred'
        order by coalesce((name.value->>'sortOrder')::integer, 0), name.value->>'name'
        limit 1
      ), system_manifest.master_key) as system_name
    from private.clinical_master_release_payload_owner_manifest diagnosis_manifest
    join master.master_record_versions version
      on version.master_record_id = diagnosis_manifest.master_record_id
     and version.revision = diagnosis_manifest.effective_revision
    cross join lateral pg_catalog.jsonb_array_elements(
      diagnosis_manifest.relation_content->'diagnosisCategoryLinks'
    ) primary_link(value)
    join private.clinical_master_release_payload_owner_manifest disease_group_manifest
      on disease_group_manifest.release_id = diagnosis_manifest.release_id
     and disease_group_manifest.master_record_id = (primary_link.value->>'categoryMasterRecordId')::uuid
     and disease_group_manifest.record_type = 'diagnosis_category'
    join private.clinical_master_release_payload_owner_manifest system_manifest
      on system_manifest.release_id = diagnosis_manifest.release_id
     and system_manifest.master_record_id =
       (disease_group_manifest.relation_content->>'parentMasterRecordId')::uuid
     and system_manifest.record_type = 'diagnosis_category'
    where diagnosis_manifest.release_id = p_release_id
      and diagnosis_manifest.record_type = 'diagnosis'
      and diagnosis_manifest.included
      and coalesce((primary_link.value->>'isPrimary')::boolean, false)
    order by diagnosis_manifest.master_key
  loop
    v_projection := pg_catalog.jsonb_build_object(
      'source', 'clinical-master',
      'sourceMasterRecordId', v_row.diagnosis_id,
      'masterKey', v_row.master_key,
      'masterRevision', v_row.current_revision,
      'code', null,
      'name', v_row.diagnosis_name,
      'synonyms', pg_catalog.to_jsonb(v_row.synonyms),
      'system', pg_catalog.jsonb_build_object('id', v_row.system_id, 'name', v_row.system_name),
      'diseaseGroup', pg_catalog.jsonb_build_object('id', v_row.disease_group_id, 'name', v_row.disease_group_name),
      'sourceVersionSnapshot', v_row.snapshot
    );
    v_fingerprint := private.clinical_master_sha256(v_projection);
    v_existing_fingerprint := null;
    select source_projection_fingerprint into v_existing_fingerprint
    from public.diagnosis_catalog
    where workspace_id = p_workspace_id
      and source_master_record_id = v_row.diagnosis_id;
    insert into public.diagnosis_catalog(
      workspace_id, code, name, synonyms, is_active,
      source_master_record_id, master_revision, first_adopted_revision, last_applied_revision,
      system_master_record_id, system_name, disease_group_master_record_id, disease_group_name,
      source_projection_snapshot, source_projection_fingerprint,
      availability_state, customization_state, merge_state, updated_at
    ) values (
      p_workspace_id, null, v_row.diagnosis_name, v_row.synonyms, true,
      v_row.diagnosis_id, v_row.current_revision, v_row.current_revision, v_row.current_revision,
      v_row.system_id, v_row.system_name, v_row.disease_group_id, v_row.disease_group_name,
      v_projection, v_fingerprint, 'active', 'unmodified', 'synced', pg_catalog.now()
    )
    on conflict (workspace_id, source_master_record_id) where source_master_record_id is not null
    do update set
      code = case when diagnosis_catalog.customization_state = 'unmodified' then excluded.code else diagnosis_catalog.code end,
      name = case when diagnosis_catalog.customization_state = 'unmodified' then excluded.name else diagnosis_catalog.name end,
      synonyms = case when diagnosis_catalog.customization_state = 'unmodified' then excluded.synonyms else diagnosis_catalog.synonyms end,
      is_active = case when diagnosis_catalog.customization_state = 'unmodified' then true else diagnosis_catalog.is_active end,
      master_revision = excluded.master_revision,
      last_applied_revision = case when diagnosis_catalog.customization_state = 'unmodified' then excluded.last_applied_revision else diagnosis_catalog.last_applied_revision end,
      system_master_record_id = case when diagnosis_catalog.customization_state = 'unmodified' then excluded.system_master_record_id else diagnosis_catalog.system_master_record_id end,
      system_name = case when diagnosis_catalog.customization_state = 'unmodified' then excluded.system_name else diagnosis_catalog.system_name end,
      disease_group_master_record_id = case when diagnosis_catalog.customization_state = 'unmodified' then excluded.disease_group_master_record_id else diagnosis_catalog.disease_group_master_record_id end,
      disease_group_name = case when diagnosis_catalog.customization_state = 'unmodified' then excluded.disease_group_name else diagnosis_catalog.disease_group_name end,
      source_projection_snapshot = excluded.source_projection_snapshot,
      catalog_revision = case
        when diagnosis_catalog.source_projection_fingerprint is distinct from excluded.source_projection_fingerprint
          and diagnosis_catalog.customization_state = 'unmodified'
        then diagnosis_catalog.catalog_revision + 1
        else diagnosis_catalog.catalog_revision
      end,
      source_projection_fingerprint = excluded.source_projection_fingerprint,
      availability_state = case when diagnosis_catalog.customization_state = 'unmodified' then 'active' else diagnosis_catalog.availability_state end,
      merge_state = case when diagnosis_catalog.customization_state = 'unmodified' then 'synced' else 'review_required' end,
      updated_at = pg_catalog.now()
    where diagnosis_catalog.master_revision is distinct from excluded.master_revision
      or diagnosis_catalog.source_projection_fingerprint is distinct from excluded.source_projection_fingerprint
      or diagnosis_catalog.merge_state is distinct from (
        case when diagnosis_catalog.customization_state = 'unmodified' then 'synced' else 'review_required' end
      )
      or (
        diagnosis_catalog.customization_state = 'unmodified'
        and (
          diagnosis_catalog.code is distinct from excluded.code
          or diagnosis_catalog.name is distinct from excluded.name
          or diagnosis_catalog.synonyms is distinct from excluded.synonyms
          or not diagnosis_catalog.is_active
          or diagnosis_catalog.availability_state is distinct from 'active'
          or diagnosis_catalog.system_master_record_id is distinct from excluded.system_master_record_id
          or diagnosis_catalog.system_name is distinct from excluded.system_name
          or diagnosis_catalog.disease_group_master_record_id is distinct from excluded.disease_group_master_record_id
          or diagnosis_catalog.disease_group_name is distinct from excluded.disease_group_name
        )
      );

    select id, customization_state into v_catalog_id, v_customization_state
    from public.diagnosis_catalog
    where workspace_id = p_workspace_id and source_master_record_id = v_row.diagnosis_id;
    if v_customization_state = 'unmodified'
      and (
        v_existing_fingerprint is distinct from v_fingerprint
        or not exists (
          select 1 from public.diagnosis_catalog_classifications
          where workspace_id = p_workspace_id and diagnosis_catalog_id = v_catalog_id
        )
      ) then
      delete from public.diagnosis_catalog_classifications
      where workspace_id = p_workspace_id and diagnosis_catalog_id = v_catalog_id;
      for v_classification in
      select
        system_manifest.master_record_id as system_id,
        coalesce((
          select name.value->>'name'
          from pg_catalog.jsonb_array_elements(system_manifest.base_content->'names') name(value)
          where name.value->>'languageCode' = 'ko'
            and name.value->>'nameKind' = 'preferred'
          order by coalesce((name.value->>'sortOrder')::integer, 0), name.value->>'name'
          limit 1
        ), system_manifest.master_key) as system_name,
        system_manifest.effective_revision as system_revision,
        disease_group_manifest.master_record_id as disease_group_id,
        coalesce((
          select name.value->>'name'
          from pg_catalog.jsonb_array_elements(disease_group_manifest.base_content->'names') name(value)
          where name.value->>'languageCode' = 'ko'
            and name.value->>'nameKind' = 'preferred'
          order by coalesce((name.value->>'sortOrder')::integer, 0), name.value->>'name'
          limit 1
        ), disease_group_manifest.master_key) as disease_group_name,
        disease_group_manifest.effective_revision as disease_group_revision,
        coalesce((link.value->>'isPrimary')::boolean, false) as is_primary,
        (link.value->>'sortOrder')::integer as sort_order
      from pg_catalog.jsonb_array_elements(
        v_row.relation_content->'diagnosisCategoryLinks'
      ) link(value)
      join private.clinical_master_release_payload_owner_manifest disease_group_manifest
        on disease_group_manifest.release_id = p_release_id
       and disease_group_manifest.master_record_id = (link.value->>'categoryMasterRecordId')::uuid
       and disease_group_manifest.record_type = 'diagnosis_category'
      join private.clinical_master_release_payload_owner_manifest system_manifest
        on system_manifest.release_id = p_release_id
       and system_manifest.master_record_id =
         (disease_group_manifest.relation_content->>'parentMasterRecordId')::uuid
       and system_manifest.record_type = 'diagnosis_category'
      order by (link.value->>'sortOrder')::integer, disease_group_manifest.master_key
      loop
      v_projection := pg_catalog.jsonb_build_object(
        'diagnosisCatalogId', v_catalog_id,
        'systemMasterRecordId', v_classification.system_id,
        'systemRevision', v_classification.system_revision,
        'systemLabel', v_classification.system_name,
        'diseaseGroupMasterRecordId', v_classification.disease_group_id,
        'diseaseGroupRevision', v_classification.disease_group_revision,
        'diseaseGroupLabel', v_classification.disease_group_name,
        'isPrimary', v_classification.is_primary,
        'sortOrder', v_classification.sort_order
      );
      insert into public.diagnosis_catalog_classifications(
        workspace_id, diagnosis_catalog_id,
        system_master_record_id, system_name,
        disease_group_master_record_id, disease_group_name,
        disease_group_master_revision, system_master_revision,
        is_primary, sort_order, source_projection_snapshot, source_projection_fingerprint
      ) values (
        p_workspace_id, v_catalog_id,
        v_classification.system_id, v_classification.system_name,
        v_classification.disease_group_id, v_classification.disease_group_name,
        v_classification.disease_group_revision, v_classification.system_revision,
        v_classification.is_primary, v_classification.sort_order,
        v_projection, private.clinical_master_sha256(v_projection)
      );
      end loop;
    end if;
    v_adopted := v_adopted + 1;
  end loop;

  update public.diagnosis_catalog catalog
  set is_active = false, availability_state = 'inactive', updated_at = pg_catalog.now()
  where catalog.workspace_id = p_workspace_id
    and catalog.source_master_record_id is not null
    and catalog.customization_state = 'unmodified'
    and not exists (
      select 1
      from private.clinical_master_release_payload_owner_manifest source
      where source.release_id = p_release_id
        and source.master_record_id = catalog.source_master_record_id
        and source.record_type = 'diagnosis'
        and source.included
    );

  if v_adopted <> (
    select count(*) from private.clinical_master_release_payload_owner_manifest
    where release_id = p_release_id and record_type = 'diagnosis' and included
  ) then
    raise exception 'diagnosis_catalog_adopted_count_mismatch' using errcode = '23514';
  end if;
  select count(*), private.clinical_master_sha256(coalesce(pg_catalog.jsonb_agg(
    pg_catalog.jsonb_build_object(
      'id', id, 'sourceMasterRecordId', source_master_record_id,
      'sourceRevision', master_revision, 'catalogRevision', catalog_revision, 'availability', availability_state,
      'customization', customization_state, 'merge', merge_state,
      'sourceFingerprint', source_projection_fingerprint
    ) order by id
  ), '[]'::jsonb))
  into v_after_count, v_after_fingerprint
  from public.diagnosis_catalog where workspace_id = p_workspace_id;
  insert into private.clinical_master_diagnosis_adoption_events(
    workspace_id, release_id, payload_fingerprint,
    before_count, after_count, before_fingerprint, after_fingerprint, operation_label
  ) values (
    p_workspace_id, p_release_id, v_release.source_fingerprint,
    v_before_count, v_after_count, v_before_fingerprint, v_after_fingerprint,
    'synthetic-diagnosis-runtime-adoption'
  );
  return pg_catalog.jsonb_build_object(
    'workspaceId', p_workspace_id,
    'releaseId', p_release_id,
    'adoptedCount', v_adopted
  );
end;
$function$;

revoke all on function private.clair_adopt_diagnosis_release_to_workspace(text, uuid)
  from public, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION private.publish_clinical_master_diagnosis_release(p_payload jsonb, p_actor_user_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_payload jsonb;
  v_fingerprint text;
  v_release_key text;
  v_release master.master_releases%rowtype;
  v_existing master.master_releases%rowtype;
  v_record jsonb;
  v_link jsonb;
  v_name jsonb;
  v_source jsonb;
  v_detail jsonb;
  v_master_key text;
  v_record_type text;
  v_record_id uuid;
  v_parent_id uuid;
  v_category_id uuid;
  v_revision integer;
  v_latest_revision integer;
  v_snapshot jsonb;
  v_latest_snapshot jsonb;
  v_relation_snapshot jsonb;
  v_source_id uuid;
  v_record_count integer;
  v_system_count integer;
  v_group_count integer;
  v_diagnosis_count integer;
  v_link_count integer;
  v_primary_count integer;
  v_published_by_label text;
  v_workspace_adoptions jsonb;
begin
  if p_payload is null or pg_catalog.jsonb_typeof(p_payload) <> 'object' then
    raise exception 'clinical_master_payload_object_required' using errcode = '22023';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('clinical_master_phase_1a_1_publication', 0)
  );
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('clinical_master_phase_1a1_publication', 0)
  );
  if exists (
    select 1 from pg_catalog.jsonb_object_keys(p_payload) key
    where key not in ('releaseKey','releaseNotes','publishedByLabel','records','diagnosisCategoryLinks')
  ) then
    raise exception 'clinical_master_diagnosis_payload_field_unknown' using errcode = '22023';
  end if;
  if pg_catalog.jsonb_typeof(p_payload->'records') <> 'array'
    or pg_catalog.jsonb_array_length(p_payload->'records') = 0 then
    raise exception 'clinical_master_records_required' using errcode = '22023';
  end if;
  if pg_catalog.jsonb_typeof(coalesce(p_payload->'diagnosisCategoryLinks','null'::jsonb)) <> 'array' then
    raise exception 'clinical_master_diagnosis_links_array_required' using errcode = '22023';
  end if;
  v_published_by_label := pg_catalog.btrim(coalesce(p_payload->>'publishedByLabel',''));
  if v_published_by_label = '' then
    raise exception 'clinical_master_published_by_label_required' using errcode = '22023';
  end if;

  for v_record in
    select value from pg_catalog.jsonb_array_elements(p_payload->'records') records(value)
  loop
    if pg_catalog.jsonb_typeof(v_record) <> 'object'
      or exists (
        select 1 from pg_catalog.jsonb_object_keys(v_record) key
        where key not in ('masterKey','recordType','lifecycleStatus','safetyStatus','safetyReason','changeSummary','sourceAssertionScope','sourceNotes','names','source','detail')
      ) then
      raise exception 'clinical_master_diagnosis_record_contract_failed' using errcode = '22023';
    end if;
    v_master_key := pg_catalog.btrim(coalesce(v_record->>'masterKey',''));
    v_record_type := pg_catalog.btrim(coalesce(v_record->>'recordType',''));
    if v_master_key = '' or v_record_type not in ('diagnosis_category','diagnosis') then
      raise exception 'clinical_master_diagnosis_record_invalid' using errcode = '22023';
    end if;
    if coalesce(v_record->>'lifecycleStatus','published') <> 'published'
      or coalesce(v_record->>'safetyStatus','normal') <> 'normal' then
      raise exception 'clinical_master_diagnosis_record_not_publishable' using errcode = '22023';
    end if;
    if pg_catalog.jsonb_typeof(coalesce(v_record->'names','null'::jsonb)) <> 'array'
      or not exists (
        select 1 from pg_catalog.jsonb_array_elements(v_record->'names') names(value)
        where value->>'languageCode' = 'ko' and value->>'nameKind' = 'preferred'
          and pg_catalog.btrim(coalesce(value->>'name','')) <> ''
      ) then
      raise exception 'clinical_master_diagnosis_preferred_ko_name_required' using errcode = '22023';
    end if;
    if pg_catalog.jsonb_typeof(coalesce(v_record->'source','null'::jsonb)) <> 'object'
      or v_record->'source'->>'sourceType' <> 'synthetic'
      or pg_catalog.btrim(coalesce(v_record->'source'->>'title','')) = '' then
      raise exception 'clinical_master_diagnosis_synthetic_source_required' using errcode = '22023';
    end if;
    v_detail := coalesce(v_record->'detail','{}'::jsonb);
    if v_record_type = 'diagnosis_category' then
      if exists (
        select 1 from pg_catalog.jsonb_object_keys(v_detail) key
        where key not in ('categoryKind','parentMasterKey','sortOrder')
      ) or v_detail->>'categoryKind' not in ('system','disease_group')
        or coalesce((v_detail->>'sortOrder')::integer, 0) < 0 then
        raise exception 'clinical_master_diagnosis_category_detail_invalid' using errcode = '22023';
      end if;
      if (v_detail->>'categoryKind' = 'system' and nullif(pg_catalog.btrim(coalesce(v_detail->>'parentMasterKey','')), '') is not null)
        or (v_detail->>'categoryKind' = 'disease_group' and nullif(pg_catalog.btrim(coalesce(v_detail->>'parentMasterKey','')), '') is null) then
        raise exception 'clinical_master_diagnosis_category_parent_invalid' using errcode = '23514';
      end if;
    elsif v_detail <> '{}'::jsonb then
      raise exception 'clinical_master_diagnosis_detail_must_be_empty' using errcode = '22023';
    end if;
  end loop;

  if (
    select count(*) from (
      select value->>'masterKey' key
      from pg_catalog.jsonb_array_elements(p_payload->'records') records(value)
      group by value->>'masterKey' having count(*) > 1
    ) duplicates
  ) > 0 then
    raise exception 'clinical_master_diagnosis_master_key_duplicate' using errcode = '23505';
  end if;

  select count(*) filter (where value->>'recordType' = 'diagnosis_category' and value->'detail'->>'categoryKind' = 'system'),
         count(*) filter (where value->>'recordType' = 'diagnosis_category' and value->'detail'->>'categoryKind' = 'disease_group'),
         count(*) filter (where value->>'recordType' = 'diagnosis')
    into v_system_count, v_group_count, v_diagnosis_count
  from pg_catalog.jsonb_array_elements(p_payload->'records') records(value);

  if v_system_count < 1
    or v_group_count < 1
    or v_diagnosis_count < 1
    or pg_catalog.jsonb_array_length(p_payload->'diagnosisCategoryLinks') < v_diagnosis_count then
    raise exception 'clinical_master_diagnosis_release_shape_invalid'
      using errcode = '23514',
        detail = pg_catalog.format(
          'systems=%s disease_groups=%s diagnoses=%s links=%s',
          v_system_count,
          v_group_count,
          v_diagnosis_count,
          pg_catalog.jsonb_array_length(p_payload->'diagnosisCategoryLinks')
        );
  end if;

  if exists (
    select 1
    from pg_catalog.jsonb_array_elements(p_payload->'records') groups(value)
    where value->>'recordType' = 'diagnosis_category'
      and value->'detail'->>'categoryKind' = 'disease_group'
      and not exists (
        select 1 from pg_catalog.jsonb_array_elements(p_payload->'records') systems(value)
        where value->>'recordType' = 'diagnosis_category'
          and value->'detail'->>'categoryKind' = 'system'
          and value->>'masterKey' = groups.value->'detail'->>'parentMasterKey'
      )
  ) then
    raise exception 'clinical_master_diagnosis_parent_must_be_payload_system' using errcode = '23503';
  end if;

  for v_link in
    select value from pg_catalog.jsonb_array_elements(p_payload->'diagnosisCategoryLinks') links(value)
  loop
    if pg_catalog.jsonb_typeof(v_link) <> 'object'
      or exists (
        select 1 from pg_catalog.jsonb_object_keys(v_link) key
        where key not in ('diagnosisMasterKey','categoryMasterKey','isPrimary','sortOrder')
      ) or coalesce((v_link->>'sortOrder')::integer, -1) < 0
      or not exists (
        select 1 from pg_catalog.jsonb_array_elements(p_payload->'records') diagnoses(value)
        where value->>'recordType' = 'diagnosis'
          and value->>'masterKey' = v_link->>'diagnosisMasterKey'
      ) or not exists (
        select 1 from pg_catalog.jsonb_array_elements(p_payload->'records') groups(value)
        where value->>'recordType' = 'diagnosis_category'
          and value->'detail'->>'categoryKind' = 'disease_group'
          and value->>'masterKey' = v_link->>'categoryMasterKey'
      ) then
      raise exception 'clinical_master_diagnosis_link_invalid' using errcode = '23514';
    end if;
  end loop;

  if exists (
    select 1
    from pg_catalog.jsonb_array_elements(p_payload->'records') diagnoses(value)
    where value->>'recordType' = 'diagnosis'
      and (
        select count(*) from pg_catalog.jsonb_array_elements(p_payload->'diagnosisCategoryLinks') links(value)
        where value->>'diagnosisMasterKey' = diagnoses.value->>'masterKey'
      ) < 1
  ) then
    raise exception 'clinical_master_diagnosis_link_required' using errcode = '23514';
  end if;
  if exists (
    select 1
    from pg_catalog.jsonb_array_elements(p_payload->'records') diagnoses(value)
    where value->>'recordType' = 'diagnosis'
      and (
        select count(*) from pg_catalog.jsonb_array_elements(p_payload->'diagnosisCategoryLinks') links(value)
        where value->>'diagnosisMasterKey' = diagnoses.value->>'masterKey'
          and coalesce((value->>'isPrimary')::boolean, false)
      ) <> 1
  ) then
    raise exception 'clinical_master_diagnosis_exactly_one_primary_required' using errcode = '23514';
  end if;
  if exists (
    select 1 from (
      select value->>'diagnosisMasterKey', value->>'categoryMasterKey'
      from pg_catalog.jsonb_array_elements(p_payload->'diagnosisCategoryLinks') links(value)
      group by value->>'diagnosisMasterKey', value->>'categoryMasterKey'
      having count(*) > 1
    ) duplicates
  ) then
    raise exception 'clinical_master_diagnosis_link_duplicate' using errcode = '23505';
  end if;
  if exists (
    select 1 from (
      select value->>'diagnosisMasterKey', (value->>'sortOrder')::integer
      from pg_catalog.jsonb_array_elements(p_payload->'diagnosisCategoryLinks') links(value)
      group by value->>'diagnosisMasterKey', (value->>'sortOrder')::integer
      having count(*) > 1
    ) duplicates
  ) then
    raise exception 'clinical_master_diagnosis_link_sort_order_duplicate' using errcode = '23505';
  end if;

  select pg_catalog.jsonb_build_object(
    'releaseKey', nullif(pg_catalog.btrim(coalesce(p_payload->>'releaseKey','')), ''),
    'releaseNotes', nullif(pg_catalog.btrim(coalesce(p_payload->>'releaseNotes','')), ''),
    'publishedByLabel', v_published_by_label,
    'records', coalesce(pg_catalog.jsonb_agg(value order by value->>'masterKey'), '[]'::jsonb),
    'diagnosisCategoryLinks', (
      select coalesce(pg_catalog.jsonb_agg(value order by value->>'diagnosisMasterKey', value->>'sortOrder', value->>'categoryMasterKey'), '[]'::jsonb)
      from pg_catalog.jsonb_array_elements(p_payload->'diagnosisCategoryLinks') links(value)
    )
  ) into v_payload
  from pg_catalog.jsonb_array_elements(p_payload->'records') records(value);

  v_fingerprint := private.clinical_master_sha256(v_payload);
  v_release_key := nullif(v_payload->>'releaseKey','');
  select * into v_existing
  from master.master_releases
  where source_fingerprint = v_fingerprint
  for update;
  if found then
    if v_existing.status <> 'published' then
      raise exception 'clinical_master_diagnosis_release_incomplete' using errcode = '40001';
    end if;
    return pg_catalog.jsonb_build_object(
      'releaseId', v_existing.id,
      'releaseNo', v_existing.release_no,
      'sourceFingerprint', v_existing.source_fingerprint,
      'idempotent', true,
      'recordCount', v_existing.record_count
    );
  end if;
  if v_release_key is not null and exists (
    select 1 from master.master_releases where release_key = v_release_key
  ) then
    raise exception 'clinical_master_release_key_payload_conflict' using errcode = '23505';
  end if;

  v_record_count := v_system_count + v_group_count + v_diagnosis_count;
  insert into master.master_releases(
    release_key, record_count, source_fingerprint, status, release_notes,
    published_by_user_id, published_by_label, adoption_scope
  ) values (
    v_release_key, v_record_count, v_fingerprint, 'publishing',
    nullif(v_payload->>'releaseNotes',''), p_actor_user_id, v_published_by_label, 'payload'
  ) returning * into v_release;

  insert into private.clinical_master_diagnosis_release_payloads(
    release_id, payload, payload_fingerprint
  ) values (v_release.id, v_payload, v_fingerprint);

  -- Establish immutable identities first so hierarchy/link references can be
  -- resolved without depending on authoring array order.
  for v_record in
    select value from pg_catalog.jsonb_array_elements(v_payload->'records') records(value)
    order by case
      when value->>'recordType' = 'diagnosis_category' and value->'detail'->>'categoryKind' = 'system' then 0
      when value->>'recordType' = 'diagnosis_category' then 1
      else 2
    end, value->>'masterKey'
  loop
    v_master_key := v_record->>'masterKey';
    v_record_type := v_record->>'recordType';
    select id into v_record_id from master.master_records
    where master_key = v_master_key for update;
    if found then
      if (select record_type from master.master_records where id = v_record_id) <> v_record_type then
        raise exception 'clinical_master_record_type_change_forbidden' using errcode = '23514';
      end if;
      update master.master_records
      set lifecycle_status = 'published', safety_status = 'normal', safety_reason = null,
          published_at = coalesce(published_at, pg_catalog.now()),
          updated_at = pg_catalog.now()
      where id = v_record_id;
    else
      v_record_id := extensions.gen_random_uuid();
      insert into master.master_records(
        id, master_key, record_type, lifecycle_status, safety_status, safety_reason,
        current_revision, current_release_id, published_at
      ) values (
        v_record_id, v_master_key, v_record_type, 'published', 'normal', null,
        1, v_release.id, pg_catalog.now()
      );
    end if;
  end loop;

  for v_record in
    select value from pg_catalog.jsonb_array_elements(v_payload->'records') records(value)
    where value->>'recordType' = 'diagnosis_category'
      and value->'detail'->>'categoryKind' = 'system'
  loop
    select id into v_record_id from master.master_records where master_key = v_record->>'masterKey';
    insert into master.diagnosis_categories(master_record_id, category_kind, parent_category_id, sort_order)
    values (v_record_id, 'system', null, coalesce((v_record->'detail'->>'sortOrder')::integer, 0))
    on conflict (master_record_id) do update
      set parent_category_id = null, sort_order = excluded.sort_order;
  end loop;

  for v_record in
    select value from pg_catalog.jsonb_array_elements(v_payload->'records') records(value)
    where value->>'recordType' = 'diagnosis_category'
      and value->'detail'->>'categoryKind' = 'disease_group'
  loop
    select id into v_record_id from master.master_records where master_key = v_record->>'masterKey';
    select id into v_parent_id from master.master_records
    where master_key = v_record->'detail'->>'parentMasterKey' and record_type = 'diagnosis_category';
    insert into master.diagnosis_categories(master_record_id, category_kind, parent_category_id, sort_order)
    values (v_record_id, 'disease_group', v_parent_id, coalesce((v_record->'detail'->>'sortOrder')::integer, 0))
    on conflict (master_record_id) do update
      set parent_category_id = excluded.parent_category_id, sort_order = excluded.sort_order;
  end loop;

  for v_record in
    select value from pg_catalog.jsonb_array_elements(v_payload->'records') records(value)
    where value->>'recordType' = 'diagnosis'
  loop
    select id into v_record_id from master.master_records where master_key = v_record->>'masterKey';
    insert into master.diagnoses(master_record_id) values (v_record_id)
    on conflict (master_record_id) do nothing;
    delete from master.diagnosis_category_links where diagnosis_record_id = v_record_id;
    for v_link in
      select value from pg_catalog.jsonb_array_elements(v_payload->'diagnosisCategoryLinks') links(value)
      where value->>'diagnosisMasterKey' = v_record->>'masterKey'
      order by (value->>'sortOrder')::integer, value->>'categoryMasterKey'
    loop
      select id into v_category_id from master.master_records
      where master_key = v_link->>'categoryMasterKey' and record_type = 'diagnosis_category';
      insert into master.diagnosis_category_links(
        diagnosis_record_id, diagnosis_category_id, is_primary, sort_order
      ) values (
        v_record_id, v_category_id, coalesce((v_link->>'isPrimary')::boolean, false),
        (v_link->>'sortOrder')::integer
      );
    end loop;
  end loop;

  -- Record names, source evidence, version snapshots, and review events share
  -- the same transaction and release identity.
  for v_record in
    select value from pg_catalog.jsonb_array_elements(v_payload->'records') records(value)
    order by case
      when value->>'recordType' = 'diagnosis_category'
        and value->'detail'->>'categoryKind' = 'system' then 0
      when value->>'recordType' = 'diagnosis_category' then 1
      else 2
    end, value->>'masterKey'
  loop
    select id, current_revision into v_record_id, v_revision
    from master.master_records where master_key = v_record->>'masterKey' for update;

    delete from master.master_record_names where master_record_id = v_record_id;
    for v_name in select value from pg_catalog.jsonb_array_elements(v_record->'names') names(value)
    loop
      insert into master.master_record_names(
        master_record_id, language_code, name_kind, name, normalized_name, searchable, sort_order
      ) values (
        v_record_id, v_name->>'languageCode', v_name->>'nameKind', v_name->>'name',
        pg_catalog.lower(pg_catalog.regexp_replace(pg_catalog.btrim(v_name->>'name'), '[[:space:]]+', ' ', 'g')),
        coalesce((v_name->>'searchable')::boolean, true), coalesce((v_name->>'sortOrder')::integer, 0)
      );
    end loop;

    v_source := v_record->'source';
    insert into master.master_sources(
      source_type, title, reference_uri, source_version, accessed_at, license_notes
    ) values (
      v_source->>'sourceType', v_source->>'title', nullif(v_source->>'referenceUri',''),
      nullif(v_source->>'sourceVersion',''), nullif(v_source->>'accessedAt','')::timestamptz,
      nullif(v_source->>'licenseNotes','')
    ) returning id into v_source_id;
    insert into master.master_record_sources(master_record_id, source_id, assertion_scope, notes)
    values (
      v_record_id, v_source_id,
      coalesce(nullif(v_record->>'sourceAssertionScope',''), 'synthetic diagnosis runtime demo'),
      nullif(v_record->>'sourceNotes','')
    );

    v_relation_snapshot := '{}'::jsonb;
    if v_record->>'recordType' = 'diagnosis_category' and v_record->'detail'->>'categoryKind' = 'disease_group' then
      select pg_catalog.jsonb_build_object(
        'parentMasterRecordId', parent.id,
        'parentMasterKey', parent.master_key,
        'parentRevision', parent.current_revision
      ) into v_relation_snapshot
      from master.master_records parent
      where parent.master_key = v_record->'detail'->>'parentMasterKey';
    elsif v_record->>'recordType' = 'diagnosis' then
      select pg_catalog.jsonb_build_object(
        'diagnosisCategoryLinks', coalesce(pg_catalog.jsonb_agg(
          pg_catalog.jsonb_build_object(
            'categoryMasterRecordId', category.id,
            'categoryMasterKey', category.master_key,
            'categoryRevision', category.current_revision,
            'isPrimary', link.is_primary,
            'sortOrder', link.sort_order
          ) order by link.sort_order, category.master_key
        ), '[]'::jsonb)
      ) into v_relation_snapshot
      from master.diagnosis_category_links link
      join master.master_records category on category.id = link.diagnosis_category_id
      where link.diagnosis_record_id = v_record_id;
    end if;

    v_snapshot := (v_record - 'changeSummary' - 'sourceAssertionScope' - 'sourceNotes') || v_relation_snapshot;
    select snapshot, revision into v_latest_snapshot, v_latest_revision
    from master.master_record_versions
    where master_record_id = v_record_id
    order by revision desc limit 1;
    -- Every non-idempotent release receives a release-owned version for every
    -- included record. This keeps the deferrable current-version FK valid and
    -- makes historical payload adoption independent of later releases even
    -- when a particular record's content is unchanged.
    v_revision := case
      when v_latest_snapshot is null then 1
      else v_latest_revision + 1
    end;
    insert into master.master_record_versions(
      master_record_id, revision, release_id, snapshot, change_summary,
      authored_by_label, reviewed_by_label
    ) values (
      v_record_id, v_revision, v_release.id, v_snapshot || pg_catalog.jsonb_build_object('revision', v_revision),
      nullif(v_record->>'changeSummary',''), v_published_by_label, v_published_by_label
    );
    insert into master.master_review_events(
      master_record_id, revision, event_type, actor_user_id, actor_label, source_surface
    ) values
      (v_record_id, v_revision, 'authored', p_actor_user_id, v_published_by_label, 'publisher'),
      (v_record_id, v_revision, 'validated', p_actor_user_id, v_published_by_label, 'publisher'),
      (v_record_id, v_revision, 'published', p_actor_user_id, v_published_by_label, 'publisher');
    update master.master_records
    set current_revision = v_revision, current_release_id = v_release.id, updated_at = pg_catalog.now()
    where id = v_record_id;
  end loop;

  select count(*) into v_link_count from master.diagnosis_category_links link
  join master.master_records diagnosis on diagnosis.id = link.diagnosis_record_id
  where diagnosis.current_release_id = v_release.id;
  select count(*) into v_primary_count from master.diagnosis_category_links link
  join master.master_records diagnosis on diagnosis.id = link.diagnosis_record_id
  where diagnosis.current_release_id = v_release.id and link.is_primary;
  if v_link_count <> pg_catalog.jsonb_array_length(v_payload->'diagnosisCategoryLinks')
    or v_primary_count <> v_diagnosis_count then
    raise exception 'clinical_master_diagnosis_release_relation_count_invalid' using errcode = '23514';
  end if;

  perform pg_catalog.set_config('clinical_master.manifest_write_release_id', v_release.id::text, true);
  begin
    insert into private.clinical_master_release_payload_owner_manifest(
      release_id, master_record_id, master_key, record_type, included,
      base_content, relation_content, effective_revision, content_sha256
    )
    select
      v_release.id,
      owner.id,
      owner.master_key,
      owner.record_type,
      true,
      record.value - 'changeSummary' - 'sourceAssertionScope' - 'sourceNotes',
      case
        when owner.record_type = 'diagnosis' then
          pg_catalog.jsonb_build_object('diagnosisCategoryLinks', coalesce(version.snapshot->'diagnosisCategoryLinks', '[]'::jsonb))
        when owner.record_type = 'diagnosis_category' and record.value->'detail'->>'categoryKind' = 'disease_group' then
          pg_catalog.jsonb_build_object(
            'parentMasterRecordId', version.snapshot->'parentMasterRecordId',
            'parentMasterKey', version.snapshot->'parentMasterKey',
            'parentRevision', version.snapshot->'parentRevision'
          )
        else '{}'::jsonb
      end,
      owner.current_revision,
      private.clinical_master_payload_manifest_content_sha256(
        owner.id, owner.master_key, owner.record_type, true, owner.current_revision,
        record.value - 'changeSummary' - 'sourceAssertionScope' - 'sourceNotes',
        case
          when owner.record_type = 'diagnosis' then
            pg_catalog.jsonb_build_object('diagnosisCategoryLinks', coalesce(version.snapshot->'diagnosisCategoryLinks', '[]'::jsonb))
          when owner.record_type = 'diagnosis_category' and record.value->'detail'->>'categoryKind' = 'disease_group' then
            pg_catalog.jsonb_build_object(
              'parentMasterRecordId', version.snapshot->'parentMasterRecordId',
              'parentMasterKey', version.snapshot->'parentMasterKey',
              'parentRevision', version.snapshot->'parentRevision'
            )
          else '{}'::jsonb
        end
      )
    from pg_catalog.jsonb_array_elements(v_payload->'records') record(value)
    join master.master_records owner on owner.master_key = record.value->>'masterKey'
    join master.master_record_versions version
      on version.master_record_id = owner.id and version.revision = owner.current_revision;
  exception when others then
    perform pg_catalog.set_config('clinical_master.manifest_write_release_id', '', true);
    raise;
  end;
  perform pg_catalog.set_config('clinical_master.manifest_write_release_id', '', true);
  if (select count(*) from private.clinical_master_release_payload_owner_manifest where release_id = v_release.id) <> v_record_count then
    raise exception 'clinical_master_diagnosis_payload_owner_manifest_invalid' using errcode = '23503';
  end if;

  update master.master_releases
  set status = 'published', published_at = pg_catalog.now()
  where id = v_release.id;

  -- Workspace catalogs follow the parent master: every allowlisted workspace
  -- adopts the release in the publishing transaction, so a failed adoption
  -- rolls the publication back instead of leaving a stale catalog.
  v_workspace_adoptions := private.clair_adopt_diagnosis_release_to_allowlisted_workspaces(v_release.id);

  return pg_catalog.jsonb_build_object(
    'workspaceAdoptions', v_workspace_adoptions,
    'releaseId', v_release.id,
    'releaseNo', v_release.release_no,
    'sourceFingerprint', v_fingerprint,
    'idempotent', false,
    'recordCount', v_record_count,
    'systemCount', v_system_count,
    'diseaseGroupCount', v_group_count,
    'diagnosisCount', v_diagnosis_count,
    'linkCount', v_link_count
  );
end;
$function$;

revoke all on function private.publish_clinical_master_diagnosis_release(jsonb, uuid)
  from public, anon, authenticated, service_role;
