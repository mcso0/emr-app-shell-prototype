-- CLINICAL-MASTER-PR-025: a newly expanded order-set child starts with the
-- workspace catalog's default detail inputs, the same values an individual
-- order of that catalog item starts with. The chart client can only read those
-- defaults from the set preview snapshot, which does not carry them, so it
-- sends an empty object and the child was stored as "not entered".
-- Functions only. No existing order row is rewritten.
begin;
set local lock_timeout='5s';
set local statement_timeout='120s';

create function private.clair_set_child_catalog_default_detail_inputs(
  p_workspace_id text,
  p_catalog_item_id text,
  p_clinical_order_type text
)
returns table (detail_inputs jsonb, detail_schema_version integer)
language sql
stable
security definer
set search_path = ''
as $function$
  select defaults.value, catalog.detail_schema_version
  from public.order_catalog_items catalog
  cross join lateral (
    -- Same source order as readPersistedOrderDefaults: the generic column wins
    -- when it has any key, otherwise the legacy medication metadata copy.
    -- Authority and quantity policy keys are catalog facts, not clinical inputs.
    select (
      case
        when pg_catalog.jsonb_typeof(catalog.default_detail_inputs) = 'object'
          and catalog.default_detail_inputs <> '{}'::jsonb
          then catalog.default_detail_inputs
        when pg_catalog.jsonb_typeof(
          catalog.medication_metadata -> 'defaultDetailInputs'
        ) = 'object'
          then catalog.medication_metadata -> 'defaultDetailInputs'
        else '{}'::jsonb
      end
    ) - array[
      'planOrderAuthority','manualQuantityReason','autoDispenseQuantityEnabled'
    ] as value
  ) defaults
  where catalog.workspace_id = p_workspace_id
    and catalog.id = p_catalog_item_id
    and catalog.clinical_order_type = p_clinical_order_type
    and defaults.value <> '{}'::jsonb
    -- Defaults that do not fit the order's schema are skipped, so the child
    -- stays empty and visible as "not entered" instead of failing the save.
    and private.clair_order_detail_inputs_are_valid(
      p_clinical_order_type,
      catalog.detail_schema_version,
      defaults.value
    );
$function$;

revoke all on function private.clair_set_child_catalog_default_detail_inputs(text,text,text)
  from public, anon, authenticated, service_role;

do $patch$
declare d text; old text; replacement text;
begin
 d:=pg_get_functiondef('public.clair_save_chart_order_draft_candidate_base(text,text,uuid,jsonb)'::regprocedure);

 old:='  v_now timestamptz := now();
begin';
 replacement:='  v_now timestamptz := now();
  v_existing_child_ids uuid[];
begin';
 if (length(d)-length(replace(d,old,'')))/length(old)<>1 then raise exception 'set_child_defaults_declare_anchor'; end if;
 d:=replace(d,old,replacement);

 -- Children that exist before the set writer runs keep whatever they hold,
 -- including an input the user emptied on purpose.
 old:='  perform public.clair_save_chart_order_draft_phase2_base(';
 replacement:='  select coalesce(array_agg(child.id), ''{}''::uuid[])
  into v_existing_child_ids
  from public.orders child
  where child.workspace_id = p_workspace_id
    and child.encounter_id = p_encounter_id
    and child.row_type = ''set_child'';

  perform public.clair_save_chart_order_draft_phase2_base(';
 if (length(d)-length(replace(d,old,'')))/length(old)<>1 then raise exception 'set_child_defaults_existing_anchor'; end if;
 d:=replace(d,old,replacement);

 old:='  for v_row in select value from jsonb_array_elements(v_rows) entries(value)
  loop';
 replacement:='  update public.orders child
  set
    detail_inputs = defaults.detail_inputs,
    detail_schema_version = defaults.detail_schema_version,
    updated_at = v_now
  from public.orders expanded
  cross join lateral private.clair_set_child_catalog_default_detail_inputs(
    expanded.workspace_id,
    expanded.workspace_catalog_item_id,
    expanded.clinical_order_type
  ) defaults
  where expanded.workspace_id = p_workspace_id
    and expanded.encounter_id = p_encounter_id
    and expanded.row_type = ''set_child''
    and expanded.order_confirmation_status in (''draft'',''pending'')
    and expanded.detail_inputs = ''{}''::jsonb
    and not (expanded.id = any(v_existing_child_ids))
    and child.workspace_id = expanded.workspace_id
    and child.id = expanded.id;

  for v_row in select value from jsonb_array_elements(v_rows) entries(value)
  loop';
 if (length(d)-length(replace(d,old,'')))/length(old)<>1 then raise exception 'set_child_defaults_fill_anchor'; end if;
 d:=replace(d,old,replacement);

 -- An empty object for a child created by this save means "no input yet",
 -- not "clear the defaults". Later saves send the stored values back.
 old:='      v_priority := v_child_input ->> ''priority'';
';
 replacement:='      v_priority := v_child_input ->> ''priority'';
      if v_detail_inputs = ''{}''::jsonb
        and not (v_child.id = any(v_existing_child_ids))
      then
        v_detail_inputs := v_child.detail_inputs;
        v_schema_version := v_child.detail_schema_version;
      end if;
';
 if (length(d)-length(replace(d,old,'')))/length(old)<>1 then raise exception 'set_child_defaults_child_input_anchor'; end if;
 execute replace(d,old,replacement);
end $patch$;
commit;
