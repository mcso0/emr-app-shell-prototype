-- #10 (승욱 12/18): the confirmed-order edit dialog previews how the billing
-- quantity follows a prescription change. Expose the saved price basis and the
-- automatic quantity for the saved prescription, using the same mapping as
-- clair_edit_confirmed_order. Read-only addition; no data changes.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '120s';

create function pg_temp.patch_billing_basis(signature text, old text, replacement text)
returns void language plpgsql as $$
declare definition text := pg_get_functiondef(signature::regprocedure);
begin
  if (length(definition) - length(replace(definition, old, ''))) / length(old) <> 1 then
    raise exception 'billing basis patch drift: %', signature;
  end if;
  execute replace(definition, old, replacement);
end $$;

select pg_temp.patch_billing_basis('public.clair_get_confirmed_order_edit(text,uuid,uuid)',
  $old$  'pendingFinancial',$old$,
  $new$  'billingPriceBasis',case when c.id is not null and private.clair_current_user_has_workspace_permission(p_workspace_id,'billing:view') then c.price_basis_snapshot end,
  'billingQuantityAuto',case when c.id is not null and private.clair_current_user_has_workspace_permission(p_workspace_id,'billing:view') then
    case c.price_basis_snapshot when 'per_order' then 1 when 'fixed_set' then 1
     when 'per_day' then (o.detail_inputs->>'durationDays')::numeric
     when 'per_administration' then (o.calculation_outputs->>'totalOccurrences')::numeric
     when 'per_product_unit' then (o.calculation_outputs->>'totalRequiredDispenseQuantity')::numeric
     when 'per_kg' then (o.calculation_outputs#>>'{weightSnapshot,valueKg}')::numeric end end,
  'pendingFinancial',$new$);

commit;
