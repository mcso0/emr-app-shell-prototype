-- Classification search facets follow the master order: systems by their
-- master sort order, disease groups by system order and then their own sort
-- order. Names remain the tie-breaker and the fallback for categories that
-- have no master row. Diagnosis rows, paging, permissions, and grants are
-- unchanged.

CREATE OR REPLACE FUNCTION public.clair_search_diagnosis_catalog(p_workspace_id text, p_query text DEFAULT NULL::text, p_system_id uuid DEFAULT NULL::uuid, p_disease_group_id uuid DEFAULT NULL::uuid, p_cursor text DEFAULT NULL::text, p_limit integer DEFAULT 50)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_limit integer := least(greatest(coalesce(p_limit, 50), 1), 50);
  v_cursor_parts text[];
  v_cursor_name text;
  v_cursor_id uuid;
  v_rows jsonb;
  v_systems jsonb;
  v_groups jsonb;
  v_next_cursor text;
begin
  if not private.clair_is_active_workspace_member(p_workspace_id) then
    raise exception 'workspace_membership_missing' using errcode = '42501';
  end if;
  if not private.clair_current_user_has_workspace_permission(p_workspace_id, 'chart:view') then
    raise exception 'permission_missing' using errcode = '42501';
  end if;
  if pg_catalog.length(coalesce(p_query, '')) > 120 then
    raise exception 'diagnosis_catalog_query_too_long' using errcode = '22023';
  end if;
  if p_cursor is not null then
    v_cursor_parts := pg_catalog.regexp_match(
      p_cursor,
      '^(.*)\|([0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})$',
      'i'
    );
    if v_cursor_parts is null or pg_catalog.length(v_cursor_parts[1]) = 0
      or pg_catalog.length(v_cursor_parts[1]) > 120 or pg_catalog.length(p_cursor) > 200 then
      raise exception 'diagnosis_catalog_cursor_invalid' using errcode = '22023';
    end if;
    v_cursor_name := v_cursor_parts[1];
    v_cursor_id := v_cursor_parts[2]::uuid;
  end if;

  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
    'id', systems.system_master_record_id,
    'name', systems.system_name,
    'count', systems.item_count
  ) order by (
      select category.sort_order from master.diagnosis_categories category
      where category.master_record_id = systems.system_master_record_id
    ), systems.system_name, systems.system_master_record_id), '[]'::jsonb)
  into v_systems
  from (
    select classification.system_master_record_id, classification.system_name,
      count(distinct classification.diagnosis_catalog_id)::integer item_count
    from public.diagnosis_catalog_classifications classification
    join public.diagnosis_catalog catalog
      on catalog.workspace_id = classification.workspace_id and catalog.id = classification.diagnosis_catalog_id
    where classification.workspace_id = p_workspace_id and catalog.is_active and catalog.availability_state = 'active'
    group by classification.system_master_record_id, classification.system_name
  ) systems;

  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
    'id', groups.disease_group_master_record_id,
    'name', groups.disease_group_name,
    'systemId', groups.system_master_record_id,
    'count', groups.item_count
  ) order by (
      select category.sort_order from master.diagnosis_categories category
      where category.master_record_id = groups.system_master_record_id
    ), (
      select category.sort_order from master.diagnosis_categories category
      where category.master_record_id = groups.disease_group_master_record_id
    ), groups.disease_group_name, groups.disease_group_master_record_id), '[]'::jsonb)
  into v_groups
  from (
    select classification.disease_group_master_record_id, classification.disease_group_name,
      classification.system_master_record_id,
      count(distinct classification.diagnosis_catalog_id)::integer item_count
    from public.diagnosis_catalog_classifications classification
    join public.diagnosis_catalog catalog
      on catalog.workspace_id = classification.workspace_id and catalog.id = classification.diagnosis_catalog_id
    where classification.workspace_id = p_workspace_id and catalog.is_active and catalog.availability_state = 'active'
      and (p_system_id is null or classification.system_master_record_id = p_system_id)
    group by classification.disease_group_master_record_id, classification.disease_group_name, classification.system_master_record_id
  ) groups;

  with candidates as (
    select catalog.*
    from public.diagnosis_catalog catalog
    where catalog.workspace_id = p_workspace_id
      and catalog.is_active and catalog.availability_state = 'active'
      and ((p_system_id is null and p_disease_group_id is null) or exists (
        select 1 from public.diagnosis_catalog_classifications classification
        where classification.workspace_id = catalog.workspace_id
          and classification.diagnosis_catalog_id = catalog.id
          and (p_system_id is null or classification.system_master_record_id = p_system_id)
          and (p_disease_group_id is null or classification.disease_group_master_record_id = p_disease_group_id)
      ))
      and (
        nullif(pg_catalog.btrim(coalesce(p_query,'')), '') is null
        or catalog.name ilike '%' || pg_catalog.btrim(p_query) || '%'
        or coalesce(catalog.code,'') ilike '%' || pg_catalog.btrim(p_query) || '%'
        or exists (select 1 from pg_catalog.unnest(coalesce(catalog.synonyms, '{}'::text[])) synonym where synonym ilike '%' || pg_catalog.btrim(p_query) || '%')
      )
      and (
        v_cursor_id is null
        or (pg_catalog.lower(catalog.name), catalog.id) > (v_cursor_name, v_cursor_id)
      )
    order by pg_catalog.lower(catalog.name), catalog.id
    limit v_limit + 1
  ), page as (
    select * from candidates
    order by pg_catalog.lower(name), id
    limit v_limit
  )
  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
      'catalogId', page.id,
      'masterId', page.source_master_record_id,
      'masterRevision', page.master_revision,
      'code', page.code,
      'name', page.name,
      'synonyms', pg_catalog.to_jsonb(coalesce(page.synonyms, '{}'::text[])),
      'system', pg_catalog.jsonb_build_object('id', page.system_master_record_id, 'name', page.system_name),
      'diseaseGroup', pg_catalog.jsonb_build_object('id', page.disease_group_master_record_id, 'name', page.disease_group_name)
    ) order by pg_catalog.lower(page.name), page.id), '[]'::jsonb),
    case when (select count(*) from candidates) > v_limit
      then (select pg_catalog.lower(name) || '|' || id::text from page order by pg_catalog.lower(name) desc, id desc limit 1)
      else null end
  into v_rows, v_next_cursor
  from page;

  return pg_catalog.jsonb_build_object(
    'systems', v_systems,
    'diseaseGroups', v_groups,
    'diagnoses', v_rows,
    'nextCursor', v_next_cursor
  );
end;
$function$;
