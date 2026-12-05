-- CLINICAL-MASTER-PR-025 contract. Run as postgres on a database that has the
-- Cheongdam synthetic workspace and migration 20261205103000 applied. It adds
-- the lab order set "간담도 평가 검사 조합" to a new visit the way the chart does
-- (every child input empty, schema version 1) and reads the children back.
--
-- The block always ends with "SET_CHILD_DEFAULTS_CONTRACT_ROLLBACK {...}" and
-- saves nothing. A failed expectation ends with "SET_CHILD_DEFAULTS_CONTRACT_FAILED".
-- Passed on the hosted demo database on 2026-12-05 with the migration and this
-- block in one transaction that was rolled back.

do $contract$
declare
  w constant text := 'workspace-clair-cheongdam';
  desk constant text := '49110000-0000-4000-8000-000000000005';
  vet constant text := '49110000-0000-4000-8000-000000000003';
  pat constant uuid := '49121000-0000-4000-8000-000000000008';
  r jsonb; s jsonb; child_inputs jsonb;
  e uuid; c uuid; room text; o_set uuid := gen_random_uuid();
  setrow record; kept uuid; cleared uuid; total integer; bad integer;
begin
  perform set_config('request.jwt.claim.role', 'authenticated', true);

  perform set_config('request.jwt.claim.sub', desk, true);
  r := public.clair_create_reception_walk_in_encounter(w, desk, jsonb_build_object(
    'patientId', pat,
    'guardianId', (select guardian_id from public.patient_guardians where workspace_id = w and patient_id = pat and is_primary and unlinked_at is null limit 1),
    'primaryVeterinarianId', vet, 'plannedStartAt', '2026-10-02T10:00:00+09:00', 'durationMinutes', 30, 'visitPurpose', '검진',
    'vitals', jsonb_build_object('weightKg', 4.6, 'temperatureC', 38.4)));
  e := (r #>> '{encounter,id}')::uuid;

  perform set_config('request.jwt.claim.sub', vet, true);
  select sp.id::text into room
  from public.workspace_spaces sp
  join public.workspace_space_categories ca on ca.id = sp.category_id and ca.workspace_id = sp.workspace_id
  where sp.workspace_id = w and sp.archived_at is null and ca.archived_at is null and ca.icon_key = 'consult'
  order by ca.sort_order, sp.sort_order, sp.name, sp.id limit 1;
  r := public.clair_call_consultation_queue(w, vet, e, room);
  c := (r -> 'chart' ->> 'id')::uuid;

  select st.id set_id, st.current_revision_id rev_id, rv.revision_no into setrow
  from public.order_sets st join public.order_set_revisions rv on rv.id = st.current_revision_id
  where st.workspace_id = w and st.set_name = '간담도 평가 검사 조합' and st.availability_status = 'active';
  if not found then raise exception 'SET_CHILD_DEFAULTS_CONTRACT_FAILED fixture set missing'; end if;

  -- First save, exactly as the chart sends a newly added set.
  s := public.clair_save_chart_order_draft_for_chart(w, vet, e, c, jsonb_build_object(
    'expectedEtag', public.clair_get_chart_order_draft(w, e) ->> 'etag',
    'rows', jsonb_build_array(jsonb_build_object(
      'rowType', 'set', 'orderId', o_set, 'sourceSetId', setrow.set_id, 'sourceSetRevisionId', setrow.rev_id, 'sourceSetRevisionNo', setrow.revision_no,
      'selectionIntent', jsonb_build_object('items', (
        select jsonb_agg(jsonb_build_object('revisionItemId', i.id, 'selected', true, 'quantity', 1) order by i.sort_order)
        from public.order_set_revision_items i where i.order_set_id = setrow.set_id and i.revision_id = setrow.rev_id)),
      'detailInputs', '{}'::jsonb, 'detailSchemaVersion', 1, 'priority', 'normal',
      'childInputs', (
        select jsonb_agg(jsonb_build_object('revisionItemId', i.id, 'detailInputs', '{}'::jsonb,
          'detailSchemaVersion', 1, 'priority', 'normal') order by i.sort_order)
        from public.order_set_revision_items i where i.order_set_id = setrow.set_id and i.revision_id = setrow.rev_id)))));

  select count(*),
    count(*) filter (where
      ch.detail_inputs is distinct from ci.default_detail_inputs - array['planOrderAuthority','manualQuantityReason','autoDispenseQuantityEnabled']
      or ch.detail_schema_version is distinct from ci.detail_schema_version
      or not private.clair_order_detail_inputs_are_valid(ch.clinical_order_type, ch.detail_schema_version, ch.detail_inputs, true))
  into total, bad
  from public.orders ch
  join public.order_catalog_items ci on ci.workspace_id = ch.workspace_id and ci.id = ch.workspace_catalog_item_id
  where ch.workspace_id = w and ch.parent_chart_order_line_id = o_set and ch.row_type = 'set_child';
  if total = 0 or bad <> 0 then
    raise exception 'SET_CHILD_DEFAULTS_CONTRACT_FAILED first save: % of % children without complete catalog defaults', bad, total;
  end if;

  -- Second save: an existing child the user emptied stays empty, an edited one keeps the edit.
  select min(ch.id::text)::uuid, max(ch.id::text)::uuid into kept, cleared
  from public.orders ch where ch.workspace_id = w and ch.parent_chart_order_line_id = o_set and ch.row_type = 'set_child';
  select jsonb_agg(jsonb_build_object(
    'revisionItemId', ch.source_set_revision_item_id,
    'detailInputs', case
      when ch.id = cleared then '{}'::jsonb
      when ch.id = kept then ch.detail_inputs || jsonb_build_object('collectionCondition', '계약 검증 수정값')
      else ch.detail_inputs end,
    'detailSchemaVersion', ch.detail_schema_version, 'priority', 'normal'))
  into child_inputs
  from public.orders ch where ch.workspace_id = w and ch.parent_chart_order_line_id = o_set and ch.row_type = 'set_child';
  s := public.clair_save_chart_order_draft_for_chart(w, vet, e, c, jsonb_build_object(
    'expectedEtag', public.clair_get_chart_order_draft(w, e) ->> 'etag',
    'rows', jsonb_build_array(jsonb_build_object(
      'rowType', 'set', 'orderId', o_set, 'sourceSetId', setrow.set_id, 'sourceSetRevisionId', setrow.rev_id, 'sourceSetRevisionNo', setrow.revision_no,
      'selectionIntent', jsonb_build_object('items', (
        select jsonb_agg(jsonb_build_object('revisionItemId', i.id, 'selected', true, 'quantity', 1) order by i.sort_order)
        from public.order_set_revision_items i where i.order_set_id = setrow.set_id and i.revision_id = setrow.rev_id)),
      'detailInputs', '{}'::jsonb, 'detailSchemaVersion', 1, 'priority', 'normal',
      'childInputs', child_inputs))));
  if (select detail_inputs from public.orders where id = cleared) <> '{}'::jsonb
    or (select detail_inputs ->> 'collectionCondition' from public.orders where id = kept) is distinct from '계약 검증 수정값' then
    raise exception 'SET_CHILD_DEFAULTS_CONTRACT_FAILED second save must keep user input: cleared %, kept %',
      (select detail_inputs from public.orders where id = cleared), (select detail_inputs from public.orders where id = kept);
  end if;

  raise exception 'SET_CHILD_DEFAULTS_CONTRACT_ROLLBACK passed %', jsonb_build_object('children', total);
end;
$contract$;
