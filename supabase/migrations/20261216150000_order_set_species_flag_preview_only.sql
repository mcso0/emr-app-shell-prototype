-- Fix for 20261216130000/20261216140000: those added a 40th key
-- (speciesCompatible) to every expanded set item. The draft/confirm save path
-- stores the expanded items verbatim as the set parent's applied_snapshot.items,
-- and private.clair_b3_assert_set_child_lineage requires exactly the 39 known
-- item keys, so every chart set save failed at commit with
-- order_set_snapshot_items_invalid (parent stayed 미입력, no children).
-- The flag is only needed by the add-order dialog preview, so emit it for
-- p_operation = 'preview' only; stored snapshots keep the schemaVersion 1 shape.
set lock_timeout='5s';
set statement_timeout='120s';

create or replace function private.clair_b3_expand_chart_order_set(
  p_workspace_id text,
  p_encounter_id uuid,
  p_set_id text,
  p_revision_id uuid,
  p_selection_intent jsonb,
  p_operation text default 'preview',
  p_parent_order_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, private, master, extensions, pg_temp, pg_catalog
as $$
declare
  v_set public.order_sets%rowtype;
  v_revision public.order_set_revisions%rowtype;
  v_leaf record;
  v_selection_item jsonb;
  v_explicit_selected boolean;
  v_explicit_quantity numeric;
  v_has_explicit boolean;
  v_default_selected boolean;
  v_selected boolean;
  v_patient_species text;
  v_species_compatible boolean;
  v_default_quantity numeric;
  v_quantity numeric;
  v_quantity_source text;
  v_billing boolean;
  v_tax_type text;
  v_rounding_rule text;
  v_rounding_result numeric;
  -- The set is an aggregate of already-rounded A3 child line results.  A3
  -- owns each leaf rule/result; this neutral value records that B3 performs no
  -- second aggregate rounding and is independent of leaf selection order.
  v_set_rounding_rule text := 'as_is';
  v_set_rounding_result numeric;
  v_child_subtotal numeric := 0;
  v_explicit_extra_subtotal numeric := 0;
  v_selected_count integer := 0;
  v_item_count integer := 0;
  v_child_sort integer := 0;
  v_set_price numeric;
  v_final_total numeric;
  v_range_input numeric;
  v_range_id uuid;
  v_items jsonb := '[]'::jsonb;
  v_selection_items jsonb := coalesce(p_selection_intent -> 'items', '[]'::jsonb);
  v_canonical_selection jsonb;
  v_fingerprint text;
  v_applied_snapshot jsonb;
  v_applied_price_snapshot jsonb;
  v_calculation_inputs jsonb;
  v_calculation_outputs jsonb;
begin
  if p_operation not in ('preview', 'draft', 'confirm') then
    raise exception 'invalid_order_set_operation';
  end if;
  if p_workspace_id is null or p_encounter_id is null
     or p_set_id is null or p_revision_id is null then
    raise exception 'invalid_order_set_selection';
  end if;
  perform pg_advisory_xact_lock(
    pg_catalog.hashtextextended(
      'clinical_master_workspace_adoption:' || p_workspace_id,
      0
    )
  );
  if jsonb_typeof(coalesce(p_selection_intent, '{}'::jsonb)) <> 'object'
     or not (p_selection_intent ? 'items')
     or exists (
       select 1
       from jsonb_object_keys(p_selection_intent) key_name
       where key_name not in ('items', 'rangeInput')
     )
     or jsonb_typeof(v_selection_items) is distinct from 'array' then
    raise exception 'invalid_order_set_selection';
  end if;
  if exists (
    select 1
    from jsonb_array_elements(v_selection_items) entry(value)
    where jsonb_typeof(entry.value) is distinct from 'object'
      or (select count(*) from jsonb_object_keys(entry.value)) <> 3
      or exists (
        select 1
        from jsonb_object_keys(entry.value) key_name
        where key_name not in ('revisionItemId', 'selected', 'quantity')
      )
      or private.clair_b3_safe_uuid(entry.value ->> 'revisionItemId') is null
      or jsonb_typeof(entry.value -> 'selected') is distinct from 'boolean'
      or jsonb_typeof(entry.value -> 'quantity') is distinct from 'number'
      or (entry.value ->> 'quantity')::numeric <= 0
      or (entry.value ->> 'quantity')::numeric > 999999999.999
      or (entry.value ->> 'quantity')::numeric
           <> round((entry.value ->> 'quantity')::numeric, 3)
  ) then
    raise exception 'order_set_quantity_invalid';
  end if;
  if (
    select count(*)
    from jsonb_array_elements(v_selection_items) entry(value)
  ) <> (
    select count(distinct private.clair_b3_safe_uuid(entry.value ->> 'revisionItemId'))
    from jsonb_array_elements(v_selection_items) entry(value)
  ) then
    raise exception 'order_set_duplicate_atomic';
  end if;

  if not exists (
    select 1 from public.encounters e
    where e.workspace_id = p_workspace_id
      and e.id = p_encounter_id
      and e.status <> 'cancelled'
    for update
  ) then
    raise exception 'encounter_unavailable';
  end if;
  -- Master dispensing orders carry product-licensed species (e.g. "for Cats").
  -- A set shared by dog and cat may bundle species-specific products, so only
  -- the leaves that fit this patient are selectable; the order row trigger
  -- would otherwise reject the whole chart save.
  select patient.species
  into v_patient_species
  from public.encounters encounter
  join public.patients patient
    on patient.workspace_id = encounter.workspace_id
   and patient.id = encounter.patient_id
  where encounter.workspace_id = p_workspace_id
    and encounter.id = p_encounter_id;

  select * into v_set
  from public.order_sets
  where workspace_id = p_workspace_id
    and id = p_set_id
  for update;
  if not found then
    raise exception 'order_set_not_found';
  end if;
  select * into v_revision
  from public.order_set_revisions
  where workspace_id = p_workspace_id
    and order_set_id = p_set_id
    and id = p_revision_id
  for update;
  if not found then
    raise exception 'order_set_revision_not_found';
  end if;
  if v_revision.amount_basis = 'range_price'
     and (not (p_selection_intent ? 'rangeInput')
       or jsonb_typeof(p_selection_intent -> 'rangeInput') is distinct from 'number') then
    raise exception 'order_set_range_input_required';
  end if;
  if v_revision.amount_basis <> 'range_price'
     and p_selection_intent ? 'rangeInput' then
    raise exception 'invalid_order_set_selection';
  end if;
  if v_set.availability_status <> 'active'
     or v_set.needs_composition_review
     or v_revision.validation_status <> 'valid'
     or v_revision.validation_errors <> '[]'::jsonb then
    raise exception 'order_set_member_unavailable';
  end if;
  if exists (
    select 1
    from public.order_set_revision_items root_item
    join public.order_sets child_set
      on child_set.workspace_id = root_item.workspace_id
     and child_set.id = root_item.child_order_set_id
    join public.order_set_revisions child_revision
      on child_revision.workspace_id = root_item.workspace_id
     and child_revision.order_set_id = root_item.child_order_set_id
     and child_revision.id = root_item.child_set_revision_id
    where root_item.workspace_id = p_workspace_id
      and root_item.order_set_id = p_set_id
      and root_item.revision_id = p_revision_id
      and root_item.child_kind = 'order_set'
      and (
        child_set.availability_status <> 'active'
        or child_set.needs_composition_review
        or child_revision.validation_status <> 'valid'
        or child_revision.validation_errors <> '[]'::jsonb
      )
  ) then
    raise exception 'order_set_member_unavailable';
  end if;
  if v_revision.amount_basis = 'set_fixed_price'
     and v_revision.set_price_krw is null then
    raise exception 'order_set_price_unset';
  end if;
  if v_revision.amount_basis = 'range_price' then
    begin
      v_range_input := (p_selection_intent ->> 'rangeInput')::numeric;
    exception when others then
      raise exception 'order_set_range_input_invalid';
    end;
    if v_range_input < 0 or v_range_input > 999999999.999
       or v_range_input <> round(v_range_input, 3) then
      raise exception 'order_set_range_input_invalid';
    end if;
    select id into v_range_id
    from public.order_set_revision_price_ranges
    where workspace_id = p_workspace_id
      and order_set_id = p_set_id
      and revision_id = p_revision_id
      and lower_bound <= v_range_input
      and (upper_bound is null or v_range_input < upper_bound)
    order by sort_order
    limit 1;
    if v_range_id is null then
      raise exception 'order_set_range_no_match';
    end if;
  end if;
  if exists (
    select 1
    from public.order_set_revision_items root_item
    join public.order_set_revision_items child_item
      on child_item.workspace_id = root_item.workspace_id
     and child_item.order_set_id = root_item.child_order_set_id
     and child_item.revision_id = root_item.child_set_revision_id
     and child_item.child_kind = 'order_set'
     and child_item.child_order_set_id = p_set_id
     and child_item.child_set_revision_id = p_revision_id
    where root_item.workspace_id = p_workspace_id
      and root_item.order_set_id = p_set_id
      and root_item.revision_id = p_revision_id
      and root_item.child_kind = 'order_set'
  ) then
    raise exception 'order_set_cycle_detected';
  end if;
  if exists (
    select 1
    from public.order_set_revision_items root_item
    join public.order_set_revision_items nested_item
      on nested_item.workspace_id = root_item.workspace_id
     and nested_item.order_set_id = root_item.child_order_set_id
     and nested_item.revision_id = root_item.child_set_revision_id
     and nested_item.child_kind = 'order_set'
    where root_item.workspace_id = p_workspace_id
      and root_item.order_set_id = p_set_id
      and root_item.revision_id = p_revision_id
      and root_item.child_kind = 'order_set'
  ) then
    raise exception 'order_set_depth_exceeded';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(v_selection_items) entry(value)
    where not exists (
      select 1
      from public.order_set_revision_items root_item
      where root_item.workspace_id = p_workspace_id
        and root_item.order_set_id = p_set_id
        and root_item.revision_id = p_revision_id
        and root_item.child_kind = 'atomic'
        and root_item.id = private.clair_b3_safe_uuid(entry.value ->> 'revisionItemId')
      union all
      select 1
      from public.order_set_revision_items root_item
      join public.order_set_revision_items child_item
        on child_item.workspace_id = root_item.workspace_id
       and child_item.order_set_id = root_item.child_order_set_id
       and child_item.revision_id = root_item.child_set_revision_id
       and child_item.child_kind = 'atomic'
       and child_item.id = private.clair_b3_safe_uuid(entry.value ->> 'revisionItemId')
      where root_item.workspace_id = p_workspace_id
        and root_item.order_set_id = p_set_id
        and root_item.revision_id = p_revision_id
        and root_item.child_kind = 'order_set'
    )
  ) then
    raise exception 'order_set_member_unavailable';
  end if;

  select jsonb_build_object(
    'items', coalesce(
      jsonb_agg(
        jsonb_build_object(
          'revisionItemId', private.clair_b3_safe_uuid(entry.value ->> 'revisionItemId')::text,
          'selected', (entry.value ->> 'selected')::boolean,
          'quantity', pg_catalog.trim_scale(
            (entry.value ->> 'quantity')::numeric(12,3)
          )
        )
        order by private.clair_b3_safe_uuid(entry.value ->> 'revisionItemId')
      ),
      '[]'::jsonb
    ),
    'rangeInput', case when p_selection_intent ? 'rangeInput'
      then pg_catalog.trim_scale(
        (p_selection_intent ->> 'rangeInput')::numeric(12,3)
      ) else null end
  )
  into v_canonical_selection
  from jsonb_array_elements(v_selection_items) entry(value);
  v_fingerprint := private.clair_b3_sha256(
    jsonb_build_object(
      'sourceSetId', p_set_id,
      'sourceSetRevisionId', p_revision_id,
      'selectionIntent', v_canonical_selection
    )
  );

  for v_leaf in
    select *
    from (
      select
        root_item.id as leaf_revision_item_id,
        root_item.id as root_revision_item_id,
        root_item.id as direct_revision_item_id,
        null::uuid as nested_revision_item_id,
        null::text as child_set_id,
        null::integer as child_set_revision_no,
        root_item.sort_order as root_sort_order,
        root_item.sort_order as leaf_sort_order,
        root_item.default_selected as root_default_selected,
        root_item.default_selected as leaf_default_selected,
        root_item.default_quantity as root_default_quantity,
        root_item.default_quantity as leaf_default_quantity,
        root_item.quantity_source as root_quantity_source,
        root_item.quantity_source as leaf_quantity_source,
        root_item.billing_reflection_default as root_billing_reflection,
        root_item.billing_reflection_default as leaf_billing_reflection,
        root_item.child_order_catalog_item_id as catalog_item_id,
        root_item.child_order_catalog_revision as pinned_catalog_revision,
        jsonb_build_array(
          jsonb_build_object(
            'setId', p_set_id,
            'revisionId', p_revision_id,
            'revisionItemId', root_item.id
          )
        ) as leaf_path
      from public.order_set_revision_items root_item
      where root_item.workspace_id = p_workspace_id
        and root_item.order_set_id = p_set_id
        and root_item.revision_id = p_revision_id
        and root_item.child_kind = 'atomic'
      union all
      select
        child_item.id as leaf_revision_item_id,
        root_item.id as root_revision_item_id,
        root_item.id as direct_revision_item_id,
        child_item.id as nested_revision_item_id,
        root_item.child_order_set_id as child_set_id,
        child_revision.revision_no as child_set_revision_no,
        root_item.sort_order as root_sort_order,
        child_item.sort_order as leaf_sort_order,
        root_item.default_selected as root_default_selected,
        child_item.default_selected as leaf_default_selected,
        root_item.default_quantity as root_default_quantity,
        child_item.default_quantity as leaf_default_quantity,
        root_item.quantity_source as root_quantity_source,
        child_item.quantity_source as leaf_quantity_source,
        root_item.billing_reflection_default as root_billing_reflection,
        child_item.billing_reflection_default as leaf_billing_reflection,
        child_item.child_order_catalog_item_id as catalog_item_id,
        child_item.child_order_catalog_revision as pinned_catalog_revision,
        jsonb_build_array(
          jsonb_build_object(
            'setId', p_set_id,
            'revisionId', p_revision_id,
            'revisionItemId', root_item.id
          ),
          jsonb_build_object(
            'setId', root_item.child_order_set_id,
            'revisionId', root_item.child_set_revision_id,
            'revisionItemId', child_item.id
          )
        ) as leaf_path
      from public.order_set_revision_items root_item
      join public.order_set_revision_items child_item
        on child_item.workspace_id = root_item.workspace_id
       and child_item.order_set_id = root_item.child_order_set_id
       and child_item.revision_id = root_item.child_set_revision_id
       and child_item.child_kind = 'atomic'
      join public.order_set_revisions child_revision
        on child_revision.workspace_id = child_item.workspace_id
       and child_revision.order_set_id = child_item.order_set_id
       and child_revision.id = child_item.revision_id
      where root_item.workspace_id = p_workspace_id
        and root_item.order_set_id = p_set_id
        and root_item.revision_id = p_revision_id
        and root_item.child_kind = 'order_set'
    ) leaves
    join public.order_catalog_items c
      on c.workspace_id = p_workspace_id
     and c.id = leaves.catalog_item_id
    order by root_sort_order, leaf_sort_order, leaves.catalog_item_id, leaf_revision_item_id
  loop
    v_item_count := v_item_count + 1;
    -- Flatten every active leaf so defaults and provenance are complete.  The
    -- transactional cap is enforced on the selected parent plus children
    -- below, before any draft/confirm write; an unselected leaf is not a row.
    if v_leaf.availability_status <> 'active' then
      raise exception 'order_set_member_unavailable';
    end if;
    if v_leaf.catalog_revision is distinct from v_leaf.pinned_catalog_revision then
      raise exception 'catalog_revision_requires_refresh';
    end if;
    v_species_compatible := v_leaf.clinical_order_type is distinct from 'dispensing'
      or (v_patient_species is not null
        and v_patient_species = any(v_leaf.target_species));
    v_default_selected := v_leaf.root_default_selected
      and v_leaf.leaf_default_selected
      and v_species_compatible;
    v_default_quantity := case
      when v_leaf.nested_revision_item_id is null
        then v_leaf.root_default_quantity
      else v_leaf.root_default_quantity * v_leaf.leaf_default_quantity
    end;
    v_has_explicit := false;
    v_explicit_selected := null;
    v_explicit_quantity := null;
    select
      (entry.value ->> 'selected')::boolean,
      (entry.value ->> 'quantity')::numeric
    into v_explicit_selected, v_explicit_quantity
    from jsonb_array_elements(v_selection_items) entry(value)
    where private.clair_b3_safe_uuid(entry.value ->> 'revisionItemId')
      = v_leaf.leaf_revision_item_id;
    if found then
      v_has_explicit := true;
    end if;
    v_selected := coalesce(v_explicit_selected, v_default_selected);
    if v_selected and not v_species_compatible then
      raise exception 'order_set_member_species_incompatible';
    end if;
    v_quantity := coalesce(v_explicit_quantity, v_default_quantity);
    if v_quantity <= 0 or v_quantity > 999999999.999 then
      raise exception 'order_set_quantity_invalid';
    end if;
    if v_has_explicit
       and (case when v_leaf.nested_revision_item_id is null
           then v_leaf.root_quantity_source else v_leaf.leaf_quantity_source end) = 'fixed_one'
       and v_explicit_quantity is distinct from v_default_quantity then
      raise exception 'order_set_quantity_invalid';
    end if;
    v_quantity := pg_catalog.trim_scale(v_quantity::numeric(12,3));
    v_quantity_source := case
      when v_has_explicit
       and (case when v_leaf.nested_revision_item_id is null
           then v_leaf.root_quantity_source else v_leaf.leaf_quantity_source end) <> 'fixed_one'
        then 'manual_at_apply'
      when v_leaf.nested_revision_item_id is not null then v_leaf.leaf_quantity_source
      else v_leaf.root_quantity_source
    end;
    v_rounding_rule := v_leaf.rounding_rule;
    if v_rounding_rule not in ('as_is', 'ceil', 'floor', 'round') then
      raise exception 'a3_rounding_authority_unavailable';
    end if;
    v_rounding_result := case when v_leaf.price_krw is null then null
      else private.clair_round_catalog_order_amount(
        v_leaf.price_krw * v_quantity,
        v_rounding_rule
      ) end;
    v_billing := case
      when v_leaf.nested_revision_item_id is null then v_leaf.root_billing_reflection
      else v_leaf.leaf_billing_reflection
    end;
    v_tax_type := case
      when v_leaf.tax_included then 'taxable'
      else 'non_taxable'
    end;
    if v_billing and v_leaf.price_krw is null then
      raise exception 'order_set_price_unset';
    end if;
    if v_selected then
      v_selected_count := v_selected_count + 1;
      if v_selected_count > 99 then
        raise exception 'order_set_too_many_rows';
      end if;
      v_child_subtotal := v_child_subtotal
        + coalesce(v_rounding_result, 0)
        * case when v_billing then 1 else 0 end;
      if v_revision.amount_basis in ('set_fixed_price', 'range_price')
         and v_billing then
        v_explicit_extra_subtotal := v_explicit_extra_subtotal
          + coalesce(v_rounding_result, 0);
      end if;
    end if;
    v_applied_snapshot := jsonb_build_object(
      'schemaVersion', 1,
      'rowType', 'set_child',
      'orderId', null,
      'parentOrderId', null,
      'sourceSetId', p_set_id,
      'sourceSetRevisionId', p_revision_id,
      'sourceSetRevisionNo', v_revision.revision_no,
      'sourceSetVersion', 'order-set-revision-' || v_revision.revision_no::text,
      'sourceSetRevisionItemId', v_leaf.leaf_revision_item_id,
      'childSetId', v_leaf.child_set_id,
      'childSetRevisionId', case when v_leaf.nested_revision_item_id is null
        then null else (v_leaf.leaf_path -> 1 ->> 'revisionId')::uuid end,
      'childSetRevisionNo', v_leaf.child_set_revision_no,
      'rootRevisionItemId', v_leaf.root_revision_item_id,
      'directRevisionItemId', v_leaf.direct_revision_item_id,
      'nestedRevisionItemId', v_leaf.nested_revision_item_id,
      'leafRevisionItemId', v_leaf.leaf_revision_item_id,
      'path', v_leaf.leaf_path,
      'workspaceCatalogItemId', v_leaf.id,
      'pinnedCompositionCatalogRevision', v_leaf.pinned_catalog_revision,
      'appliedCatalogRevision', v_leaf.catalog_revision,
      'sourceMasterRecordId', v_leaf.source_master_record_id,
      'sourceMasterRevision', v_leaf.source_master_revision,
      'sourcePresetId', v_leaf.standard_order_id,
      'sourcePresetVersion', v_leaf.source_preset_version,
      'sourceOrderId', v_leaf.standard_order_id,
      'sourceOrderVersion', v_leaf.source_preset_version
    ) || jsonb_build_object(
      'standardOrderName', v_leaf.standard_order_name,
      'displayName', v_leaf.in_hospital_order_name,
      'billingName', v_leaf.billing_name,
      'categoryGroup', v_leaf.category_group,
      'billingCategory', private.clair_map_catalog_category_to_billing_category(v_leaf.category_group),
      'orderType', case v_leaf.category_group
        when 'lab' then 'lab'
        when 'imaging' then 'imaging'
        when 'medication' then 'dispensing'
        else 'treatment'
      end,
      'destinationModule', v_leaf.default_destination_module,
      'taskRequired', v_leaf.default_task_required,
      'targetSpecies', to_jsonb(v_leaf.target_species),
      'careGuide', v_leaf.care_guide,
      'internalInstruction', v_leaf.internal_instruction,
      'typeSpecificRuntimeContext', v_leaf.medication_metadata,
      'salesUnit', v_leaf.sales_unit,
      'defaultQuantity', v_default_quantity,
      'defaultQuantitySource', case when v_leaf.nested_revision_item_id is null
        then v_leaf.root_quantity_source else v_leaf.leaf_quantity_source end,
      'quantity', v_quantity,
      'quantitySource', v_quantity_source,
      'defaultSelected', v_default_selected,
      'selected', v_selected,
      'billingReflectionEnabled', v_billing,
      'items', null,
      'priceKrw', v_leaf.price_krw,
      'taxType', v_tax_type,
      'taxIncluded', v_leaf.tax_included,
      'roundingRule', v_rounding_rule,
      'roundingResultKrw', v_rounding_result
    );
    v_items := v_items || jsonb_build_array(jsonb_build_object(
      'itemIndex', v_item_count,
      'revisionItemId', v_leaf.leaf_revision_item_id,
      'itemKind', 'atomic',
      'path', v_leaf.leaf_path,
      'rootRevisionItemId', v_leaf.root_revision_item_id,
      'directRevisionItemId', v_leaf.direct_revision_item_id,
      'nestedRevisionItemId', v_leaf.nested_revision_item_id,
      'leafRevisionItemId', v_leaf.leaf_revision_item_id,
      'workspaceCatalogItemId', v_leaf.id,
      'pinnedCompositionCatalogRevision', v_leaf.pinned_catalog_revision,
      'appliedCatalogRevision', v_leaf.catalog_revision,
      'defaultSelected', v_default_selected,
      'defaultQuantitySource', case when v_leaf.nested_revision_item_id is null
        then v_leaf.root_quantity_source else v_leaf.leaf_quantity_source end,
      'selected', v_selected,
      'standardOrderName', v_leaf.standard_order_name,
      'displayName', v_leaf.in_hospital_order_name,
      'billingName', v_leaf.billing_name,
      'categoryGroup', v_leaf.category_group,
      'billingCategory', private.clair_map_catalog_category_to_billing_category(v_leaf.category_group),
      'orderType', case v_leaf.category_group
        when 'lab' then 'lab'
        when 'imaging' then 'imaging'
        when 'medication' then 'dispensing'
        else 'treatment'
      end,
      'destinationModule', v_leaf.default_destination_module,
      'taskRequired', v_leaf.default_task_required,
      'targetSpecies', to_jsonb(v_leaf.target_species),
      'salesUnit', v_leaf.sales_unit,
      'careGuide', v_leaf.care_guide,
      'internalInstruction', v_leaf.internal_instruction,
      'typeSpecificRuntimeContext', v_leaf.medication_metadata,
      'sourcePresetId', v_leaf.standard_order_id,
      'sourcePresetVersion', v_leaf.source_preset_version,
      'defaultQuantity', v_default_quantity,
      'quantity', v_quantity,
      'quantitySource', v_quantity_source,
      'billingReflectionEnabled', v_billing,
      'priceKrw', v_leaf.price_krw,
      'taxType', v_tax_type,
      'taxIncluded', v_leaf.tax_included,
      'roundingRule', v_rounding_rule,
      'roundingResultKrw', v_rounding_result,
      'appliedSnapshot', v_applied_snapshot
    ) || case when p_operation = 'preview'
      then jsonb_build_object('speciesCompatible', v_species_compatible)
      else '{}'::jsonb end);
  end loop;

  if v_item_count = 0 or v_selected_count = 0 then
    raise exception 'order_set_empty_selection';
  end if;
  v_set_price := case
    when v_revision.amount_basis = 'set_fixed_price' then v_revision.set_price_krw
    when v_revision.amount_basis = 'range_price' then (
      select price_krw
      from public.order_set_revision_price_ranges
      where workspace_id = p_workspace_id
        and order_set_id = p_set_id
        and revision_id = p_revision_id
        and id = v_range_id
    )
    else null
  end;
  v_child_subtotal := pg_catalog.trim_scale(v_child_subtotal);
  v_explicit_extra_subtotal := pg_catalog.trim_scale(v_explicit_extra_subtotal);
  v_final_total := coalesce(v_set_price, 0) + v_child_subtotal;
  -- Child results have already passed the A3 catalog calculator.  Do not
  -- choose a first child rule or round the aggregate a second time.
  v_set_rounding_result := v_final_total;
  v_calculation_inputs := jsonb_build_object(
    'schemaVersion', 1,
    'selectionFingerprint', v_fingerprint,
    'selectedSetInput', case when v_revision.amount_basis = 'range_price'
      then v_range_input else null end,
    'rangeBasis', v_revision.range_basis,
    'rangeInput', v_range_input,
    'rangeId', v_range_id,
    'quantity', 1,
    'roundingRule', v_set_rounding_rule,
    'storageScale', 2
  );
  v_calculation_outputs := jsonb_build_object(
    'schemaVersion', 1,
    'childSubtotalKrw', v_child_subtotal,
    'explicitExtraSubtotalKrw', v_explicit_extra_subtotal,
    'taxAmountKrw', 0,
    'finalTotalKrw', v_final_total,
    'lineTotalKrw', coalesce(v_set_price, 0),
    'taxType', case when v_revision.amount_basis = 'included_order_sum'
      then 'derived' else v_revision.tax_type end,
    'roundingRule', v_set_rounding_rule,
    'roundingResultKrw', v_set_rounding_result
  );
  return jsonb_build_object(
    'schemaVersion', 1,
    'operation', p_operation,
    'set', jsonb_build_object(
      'sourceSetId', p_set_id,
      'sourceSetRevisionId', p_revision_id,
      'sourceSetRevisionNo', v_revision.revision_no,
      'sourceSetVersion', 'order-set-revision-' || v_revision.revision_no::text,
      'amountBasis', v_revision.amount_basis,
      'setPriceKrw', v_set_price,
      'rangeBasis', v_revision.range_basis,
      'rangeInput', v_range_input,
      'rangeId', v_range_id,
      'taxType', case when v_revision.amount_basis = 'included_order_sum'
        then 'derived' else v_revision.tax_type end,
      'billingReflectionEnabled', v_revision.billing_reflection_enabled,
      'displayName', v_revision.set_name,
      'billingName', v_revision.billing_name,
      'targetSpecies', to_jsonb(v_revision.target_species),
      'salesUnit', v_revision.sales_unit,
      'careGuide', v_revision.care_guide,
      'internalInstruction', v_revision.internal_instruction
    ),
    'items', v_items,
    'pricing', jsonb_build_object(
      'selectedSetInput', case when v_revision.amount_basis = 'range_price'
        then v_range_input else null end,
      'selectedRangeId', v_range_id,
      'rangeInput', v_range_input,
      'childSubtotalKrw', v_child_subtotal,
      'explicitExtraSubtotalKrw', v_explicit_extra_subtotal,
      'finalTotalKrw', v_final_total
    ),
    'selectionFingerprint', v_fingerprint,
    'calculationInputs', v_calculation_inputs,
    'calculationOutputs', v_calculation_outputs
  );
end;
$$;

revoke all on function private.clair_b3_expand_chart_order_set(
  text, uuid, text, uuid, jsonb, text, uuid
) from public, anon, authenticated, service_role;
