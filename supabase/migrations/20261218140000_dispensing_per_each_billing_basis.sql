-- #10 Bill dispensing orders by drug quantity when the hospital sells the
-- product per unit (sales_unit = 'per_each').
--
-- Master-origin dispensing items carry a master-controlled planOrderAuthority
-- (preset_fixed) without priceBasis, and set children carry a
-- dispensing_authority_snapshot without priceBasis. Both therefore billed one
-- unit regardless of the prescribed quantity. When the applied catalog price is
-- per unit, derive priceBasis 'per_product_unit' (billing unit = dispense unit)
-- so confirmation, post-confirm edits and the chart preview use the total
-- required dispense quantity, exactly like workspace-custom per-unit items.
-- An explicit priceBasis/billingUnit always wins; per-order (bottle) items are
-- unchanged.

create or replace function private.clair_order_dispensing_authority(p_order public.orders)
returns jsonb
language sql
stable
set search_path to 'pg_catalog'
as $function$
  select case
    when s.a is not null
      and p_order.clinical_order_type = 'dispensing'
      and nullif(s.a ->> 'priceBasis', '') is null
      and nullif(s.a ->> 'billingUnit', '') is null
      and nullif(s.a ->> 'dispenseUnit', '') is not null
      and p_order.applied_snapshot ->> 'salesUnit' = 'per_each'
      then s.a || jsonb_build_object(
        'priceBasis', 'per_product_unit',
        'billingUnit', s.a ->> 'dispenseUnit'
      )
    else s.a
  end
  from (
    select case
      when p_order.row_type = 'set_child'
        and p_order.clinical_order_type = 'dispensing'
        then nullif(p_order.dispensing_authority_snapshot, '{}'::jsonb)
      else p_order.applied_snapshot -> 'planOrderAuthority'
    end as a
  ) s;
$function$;

create or replace function private.clair_snapshot_order_billing_authority()
returns trigger
language plpgsql
security definer
set search_path to 'pg_catalog', 'public', 'private'
as $function$
declare
  v_authority jsonb := coalesce(
    new.source_snapshot -> 'dispensingAuthoritySnapshot',
    new.source_snapshot -> 'planOrderAuthority',
    new.source_snapshot #> '{appliedSnapshot,planOrderAuthority}',
    '{}'::jsonb
  );
  v_legacy_amount_basis text := coalesce(
    nullif(new.source_snapshot ->> 'appliedAmountBasis', ''),
    nullif(new.source_snapshot ->> 'amountBasis', '')
  );
  v_per_each_dispensing boolean :=
    new.source_snapshot ->> 'clinicalOrderType' = 'dispensing'
    and new.source_snapshot ->> 'salesUnit' = 'per_each'
    and nullif(v_authority ->> 'priceBasis', '') is null
    and nullif(v_authority ->> 'billingUnit', '') is null
    and nullif(v_authority ->> 'dispenseUnit', '') is not null;
  v_set_price jsonb;
begin
  select orders.applied_price_snapshot into v_set_price
  from public.orders orders
  where orders.workspace_id = new.workspace_id
    and orders.id = new.order_id
    and orders.row_type = 'set'
    and orders.applied_price_snapshot ->> 'billedAs' = 'set_parent'
    and orders.applied_price_snapshot ->> 'amountBasis' in ('set_fixed_price', 'range_price');

  new.price_basis_snapshot := coalesce(
    new.price_basis_snapshot,
    nullif(v_authority ->> 'priceBasis', ''),
    case when v_per_each_dispensing then 'per_product_unit' end,
    case v_legacy_amount_basis
      when 'fixed_order_price' then 'per_order'
      when 'per_frequency' then 'per_administration'
      when 'per_kg' then 'per_kg'
      when 'set_fixed_price' then 'fixed_set'
      else null
    end,
    case when v_set_price is not null then 'fixed_set' end
  );
  new.billing_unit_snapshot := coalesce(
    new.billing_unit_snapshot,
    nullif(v_authority ->> 'billingUnit', ''),
    case when v_per_each_dispensing then v_authority ->> 'dispenseUnit' end,
    case when v_set_price is not null then 'set' end
  );
  new.tax_class_snapshot := coalesce(
    new.tax_class_snapshot,
    nullif(v_authority ->> 'taxClass', ''),
    nullif(new.source_snapshot ->> 'taxType', ''),
    case
      when v_set_price ->> 'taxType' in ('taxable', 'non_taxable')
        then v_set_price ->> 'taxType'
    end
  );
  new.set_billing_owner_snapshot := coalesce(
    new.set_billing_owner_snapshot,
    nullif(v_authority ->> 'setBillingOwner', ''),
    case when v_set_price is not null then 'parent' end
  );
  new.set_amount_strategy_snapshot := coalesce(
    new.set_amount_strategy_snapshot,
    nullif(v_authority ->> 'setAmountStrategy', ''),
    case v_set_price ->> 'amountBasis'
      when 'set_fixed_price' then 'fixed_set'
      when 'range_price' then 'range_price'
    end
  );
  return new;
end;
$function$;
