-- Cheongdam only. Hospital-authored reference intervals for serum chemistry.
--
-- The master serum result profiles (dog and cat) carry a deliberate placeholder
-- band of 10–20 for all 33 numeric analytes. This script overrides them for the
-- Cheongdam workspace through the app's own RPC, clair_save_lab_profile_intervals,
-- as the hospital admin. Master data is not changed. Units, analytes and value
-- kinds cannot be changed by an override.
--
-- The intervals are FICTIONAL DEMO VALUES in the style of common in-clinic
-- analyzer ranges. They are not clinically validated and must not be used for
-- patient care. Known unit-label gaps in the master data: SDMA and fructosamine
-- are labeled mg/dL, and several hormone tests have no unit label.
--
-- Each of the 67 bindings (34 dog items, 33 cat items) gets the full 33-interval
-- set its profile requires. Results entered before the override keep the range
-- snapshot they were entered with.
--
-- Keep `dry := true` to preview: the block ends with "SERUM_INTERVALS_ROLLBACK {...}".

do $intervals$
declare
  w constant text := 'workspace-clair-cheongdam';
  admin constant text := '49110000-0000-4000-8000-000000000001';
  dry constant boolean := true;
  -- testMasterKey suffix -> [dog low, dog high, cat low, cat high]
  ranges constant jsonb := '{
    "chem-alp": [23, 212, 14, 111],
    "chem-alt": [10, 125, 12, 130],
    "chem-bun": [7.0, 27.0, 16.0, 36.0],
    "chem-creatinine": [0.5, 1.8, 0.8, 2.4],
    "chem-glucose": [74.0, 143.0, 74.0, 159.0],
    "chem-total-protein": [5.2, 8.2, 5.7, 8.9],
    "synthetic-03": [0, 50, 0, 48],
    "synthetic-04": [0.0, 0.9, 0.0, 0.9],
    "synthetic-05": [2.3, 4.0, 2.2, 4.0],
    "synthetic-06": [7.9, 12.0, 7.8, 11.3],
    "synthetic-07": [2.5, 6.8, 3.1, 7.5],
    "synthetic-08": [144.0, 160.0, 150.0, 165.0],
    "synthetic-09": [3.5, 5.8, 3.5, 5.8],
    "synthetic-10": [109.0, 122.0, 112.0, 129.0],
    "v4.ag-ratio": [0.70, 1.50, 0.50, 1.20],
    "v4.amylase": [500, 1500, 500, 1500],
    "v4.bile-acids": [0.0, 13.0, 0.0, 7.0],
    "v4.cholesterol": [110, 320, 65, 225],
    "v4.ck": [10, 200, 0, 314],
    "v4.cortisol": [1.00, 6.00, 1.00, 5.00],
    "v4.crp": [0.0, 1.0, 0.0, 1.0],
    "v4.direct-bilirubin": [0.0, 0.3, 0.0, 0.3],
    "v4.free-t4": [0.60, 3.70, 0.70, 2.60],
    "v4.fructosamine": [177, 314, 191, 349],
    "v4.ggt": [0, 11, 0, 4],
    "v4.globulin": [2.5, 4.5, 2.8, 5.1],
    "v4.ldh": [40, 400, 0, 798],
    "v4.lipase": [200, 1800, 100, 1400],
    "v4.saa": [0.0, 1.0, 0.0, 0.5],
    "v4.sdma": [0.0, 14.0, 0.0, 14.0],
    "v4.total-t4": [1.00, 4.00, 0.80, 4.70],
    "v4.triglyceride": [10, 100, 10, 100],
    "v4.tsh": [0.05, 0.42, 0.03, 0.30]
  }'::jsonb;
  b record; intervals jsonb; r jsonb; saved int := 0; skipped int := 0; failed int := 0; errors jsonb := '[]'::jsonb; out jsonb; missing jsonb;
begin
  perform set_config('request.jwt.claim.role', 'authenticated', true);
  perform set_config('request.jwt.claim.sub', admin, true);
  perform set_config('request.jwt.claims', json_build_object('sub', admin, 'role', 'authenticated')::text, true);

  for b in
    select bd.order_catalog_item_id, bd.species, bd.row_revision, bd.profile_version_id, bd.override_version_id, v.definition
    from public.workspace_lab_result_profile_bindings bd
    join master.lab_result_profile_versions v on v.id = bd.profile_version_id
    where bd.workspace_id = w and v.definition ->> 'profileKey' like 'cm.lab-profile.functional.cm.specimen.serum.%'
    order by bd.species, bd.order_catalog_item_id
  loop
    if b.override_version_id is not null then skipped := skipped + 1; continue; end if;
    select jsonb_agg(jsonb_build_object('testMasterKey', rule ->> 'testMasterKey', 'referenceInterval',
        case when rg is null then rule -> 'referenceInterval' else jsonb_build_object(
          'low', rg -> (case b.species when 'dog' then 0 else 2 end), 'high', rg -> (case b.species when 'dog' then 1 else 3 end),
          'lowInclusive', true, 'highInclusive', true) end)),
      jsonb_agg(rule ->> 'testMasterKey') filter (where rg is null)
      into intervals, missing
    from jsonb_array_elements(b.definition -> 'rules') rule
    left join lateral (select ranges -> replace(rule ->> 'testMasterKey', 'cm.lab-test.', '') as rg) x on true
    where rule ->> 'resultValueKind' = 'numeric';
    if missing is not null then
      failed := failed + 1; errors := errors || jsonb_build_object('item', b.order_catalog_item_id, 'missingKeys', missing); continue;
    end if;
    begin
      r := public.clair_save_lab_profile_intervals(w, b.order_catalog_item_id, b.profile_version_id, b.row_revision, gen_random_uuid(), intervals);
      saved := saved + 1;
    exception when others then
      failed := failed + 1;
      if jsonb_array_length(errors) < 6 then errors := errors || jsonb_build_object('item', b.order_catalog_item_id, 'species', b.species, 'error', sqlerrm); end if;
    end;
  end loop;

  out := jsonb_build_object('dry', dry, 'saved', saved, 'skipped', skipped, 'failed', failed, 'errors', errors,
    'bindingsWithOverride', (select count(*) from public.workspace_lab_result_profile_bindings where workspace_id = w and override_version_id is not null),
    'activeSetsNeedingRefresh', (select count(distinct s.id) from public.order_sets s
       join public.order_set_revision_items i on i.workspace_id = s.workspace_id and i.order_set_id = s.id and i.revision_id = s.current_revision_id
       join public.order_catalog_items c on c.workspace_id = i.workspace_id and c.id = i.child_order_catalog_item_id
       where s.workspace_id = w and s.availability_status = 'active' and i.child_kind = 'atomic'
         and i.child_order_catalog_revision is distinct from c.catalog_revision));
  if dry or failed > 0 then
    raise exception 'SERUM_INTERVALS_ROLLBACK %', out::text;
  end if;
end $intervals$;
