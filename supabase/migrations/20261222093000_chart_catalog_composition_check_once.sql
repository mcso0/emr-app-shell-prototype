-- Chart order search: look up lab compositions without repeating the permission check per row.
--
-- private.clair_lab_catalog_has_active_composition checks membership and permission on every
-- call, so one search of 506 orders repeated them 506 times and took about 3.7 seconds.
-- This function already requires service_catalog:view for the whole result, and that permission
-- needs an active membership, so per row only the composition itself has to be looked up.
-- Signature, owner, grants and returned rows stay the same.
--
-- Rollback: run this block again with anchor and replacement swapped.
do $composition_check$
declare
  signature regprocedure := 'public.clair_list_order_catalog_chart_search_v2(text)'::regprocedure;
  definition text := pg_get_functiondef(signature);
  anchor text := $old$not private.clair_lab_catalog_has_active_composition(p_workspace_id,catalog.id)$old$;
  replacement text := $new$not exists (
      select 1
      from public.workspace_lab_composition_revisions composition
      join public.order_sets composition_set
        on composition_set.workspace_id = composition.workspace_id
       and composition_set.id = composition.order_set_id
       and composition_set.current_revision_id = composition.order_set_revision_id
      where composition.workspace_id = p_workspace_id
        and composition.original_catalog_item_id = catalog.id
        and composition_set.availability_status = 'active'
    )$new$;
begin
  if length(definition) - length(replace(definition, anchor, '')) <> length(anchor)
    or position($perm$and private.clair_current_user_has_workspace_permission(
      p_workspace_id,
      'service_catalog:view'
    )$perm$ in definition) = 0
  then
    raise exception 'chart_catalog_composition_check_drift';
  end if;
  execute replace(definition, anchor, replacement);
end $composition_check$;
