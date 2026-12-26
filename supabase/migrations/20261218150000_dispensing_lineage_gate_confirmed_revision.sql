-- #10 follow-up: confirmed UK VMD dispensing orders could not be edited after any
-- workspace catalog revision bump (price change, memo republish), because
-- orders_zz_dispensing_lineage_gate required orders.workspace_catalog_revision and
-- source_master_revision to equal the catalog's *current* values on every update.
--
-- Drafts/inserts keep the exact current-revision check. Confirmed orders instead
-- keep their own pinned catalog item, catalog revision and master revision
-- (immutable), and must still point at the same master record. Confirmed lineage
-- immutability and the confirmed-lineage fingerprint checks are unchanged.
do $patch$
declare d text;
begin
  if (select md5(prosrc) from pg_proc where oid = 'private.clair_set_dispensing_order_lineage()'::regprocedure)
    <> '0056c21f04f314e090395174fa7de19e' then
    raise exception 'clair_set_dispensing_order_lineage_drift';
  end if;
  d := pg_get_functiondef('private.clair_set_dispensing_order_lineage()'::regprocedure);
  d := replace(d, $a$    or new.workspace_catalog_revision is distinct from v_catalog.catalog_revision
    or new.source_master_record_id is distinct from v_catalog.source_master_record_id
    or new.source_master_revision is distinct from v_catalog.source_master_revision then$a$,
  $b$    or new.source_master_record_id is distinct from v_catalog.source_master_record_id
    or (
      (tg_op = 'INSERT' or old.order_confirmation_status in ('draft', 'pending'))
      and (
        new.workspace_catalog_revision is distinct from v_catalog.catalog_revision
        or new.source_master_revision is distinct from v_catalog.source_master_revision
      )
    )
    or (
      tg_op = 'UPDATE'
      and old.order_confirmation_status not in ('draft', 'pending')
      and (
        new.workspace_catalog_item_id is distinct from old.workspace_catalog_item_id
        or new.workspace_catalog_revision is distinct from old.workspace_catalog_revision
        or new.source_master_revision is distinct from old.source_master_revision
      )
    ) then$b$);
  if d !~ 'old.workspace_catalog_revision' then
    raise exception 'clair_set_dispensing_order_lineage_patch_not_applied';
  end if;
  execute d;
end
$patch$;
