import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";

const migration = readFileSync(
  "supabase/migrations/20261216130000_order_set_species_compatible_leaves.sql",
  "utf8",
);
const followUp = readFileSync(
  "supabase/migrations/20261216140000_order_set_species_gate_all_dispensing.sql",
  "utf8",
);
const previewOnlyFlag = readFileSync(
  "supabase/migrations/20261216150000_order_set_species_flag_preview_only.sql",
  "utf8",
);
const catalogCore = readFileSync(
  "src/features/hospital-admin/server-order-catalog-core.ts",
  "utf8",
);
const draftCore = readFileSync(
  "src/features/chart/server-order-draft-persistence-core.ts",
  "utf8",
);
const chartModule = readFileSync("src/features/chart/module.tsx", "utf8");

test("set expansion leaves out dispensing products not licensed for the patient's species", () => {
  expect(migration).toContain(
    "create or replace function private.clair_b3_expand_chart_order_set(",
  );
  // Same rule as the order row trigger: only master dispensing leaves are gated.
  expect(migration).toContain(
    "v_species_compatible := v_leaf.source_dispensing_profile_id is null",
  );
  expect(migration).toContain("v_patient_species = any(v_leaf.target_species)");
  expect(migration).toMatch(
    /v_default_selected := v_leaf\.root_default_selected\s+and v_leaf\.leaf_default_selected\s+and v_species_compatible;/,
  );
  expect(migration).toContain(
    "if v_selected and not v_species_compatible then\n      raise exception 'order_set_member_species_incompatible';",
  );
  expect(migration).toContain("'speciesCompatible', v_species_compatible,");
  expect(migration).toContain(
    ") from public, anon, authenticated, service_role;",
  );
});

test("the follow-up gates every dispensing leaf, not only profile-backed ones", () => {
  expect(followUp).toContain(
    "v_species_compatible := v_leaf.clinical_order_type is distinct from 'dispensing'",
  );
  expect(followUp).not.toContain("source_dispensing_profile_id is null");
  expect(followUp).toContain("raise exception 'order_set_member_species_incompatible';");
});

test("species errors reach the chart as a specific message", () => {
  expect(catalogCore).toContain('"order_set_member_species_incompatible",');
  expect(catalogCore).toContain("speciesCompatible: false");
  expect(draftCore).toContain('"clinical_master_dispensing_species_incompatible",');
  expect(chartModule).toContain(
    "환자 종에 맞지 않는 약이 포함되어 있습니다. 해당 약을 빼고 다시 저장해 주세요.",
  );
  expect(chartModule).toContain("disabled={loading || speciesExcluded}");
});

test("the species flag is preview-only so saved set snapshots keep their 39 item keys", () => {
  // clair_b3_assert_set_child_lineage rejects any item key outside its list,
  // and the save path stores expanded items verbatim.
  expect(previewOnlyFlag).toContain(
    "create or replace function private.clair_b3_expand_chart_order_set(",
  );
  expect(previewOnlyFlag).not.toContain("'speciesCompatible', v_species_compatible,");
  expect(previewOnlyFlag).toMatch(
    /\) \|\| case when p_operation = 'preview'\s+then jsonb_build_object\('speciesCompatible', v_species_compatible\)\s+else '\{\}'::jsonb end\);/,
  );
  expect(previewOnlyFlag).toContain(
    "v_species_compatible := v_leaf.clinical_order_type is distinct from 'dispensing'",
  );
  expect(previewOnlyFlag).toContain(
    ") from public, anon, authenticated, service_role;",
  );
});
