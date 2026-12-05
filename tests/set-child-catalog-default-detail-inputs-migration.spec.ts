import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";

const migration = readFileSync(
  "supabase/migrations/20261205103000_set_child_catalog_default_detail_inputs.sql",
  "utf8",
);
const defaultsReader = readFileSync(
  "src/features/hospital-admin/persisted-order-defaults.ts",
  "utf8",
);
const contract = readFileSync(
  "tests/sql/set-child-catalog-default-detail-inputs.sql",
  "utf8",
);

test("new set children take the workspace catalog defaults on the server", () => {
  expect(migration).toContain(
    "create function private.clair_set_child_catalog_default_detail_inputs(",
  );
  expect(migration).toContain("from public.order_catalog_items catalog");
  expect(migration).toContain("catalog.clinical_order_type = p_clinical_order_type");
  expect(migration).toContain("detail_schema_version = defaults.detail_schema_version");
  // Only rows created by this save, still empty and unconfirmed, are filled.
  expect(migration).toContain("and expanded.detail_inputs = ''{}''::jsonb");
  expect(migration).toContain("and not (expanded.id = any(v_existing_child_ids))");
  expect(migration).toContain(
    "and expanded.order_confirmation_status in (''draft'',''pending'')",
  );
});

test("the defaults follow the same source rule and non-clinical keys as the client reader", () => {
  for (const key of [
    "planOrderAuthority",
    "manualQuantityReason",
    "autoDispenseQuantityEnabled",
  ]) {
    expect(defaultsReader).toContain(`delete values.${key};`);
    expect(migration).toContain(`'${key}'`);
  }
  expect(migration).toContain("catalog.medication_metadata -> 'defaultDetailInputs'");
  // Defaults that do not fit the schema are skipped instead of failing the save.
  expect(migration).toContain("and private.clair_order_detail_inputs_are_valid(");
});

test("an empty child input only means no input for a child created by the same save", () => {
  const override = migration.slice(
    migration.indexOf("      if v_detail_inputs = ''{}''::jsonb"),
    migration.indexOf("set_child_defaults_child_input_anchor"),
  );
  expect(override).toContain("and not (v_child.id = any(v_existing_child_ids))");
  expect(override).toContain("v_detail_inputs := v_child.detail_inputs;");
  expect(override).toContain("v_schema_version := v_child.detail_schema_version;");
  // The existing ids are captured before the set writer expands new children.
  expect(migration.indexOf("into v_existing_child_ids")).toBeLessThan(
    migration.indexOf("  perform public.clair_save_chart_order_draft_phase2_base(';\n if"),
  );
});

test("the patch is anchored, private, and rewrites no stored order", () => {
  expect(migration.match(/<>1 then raise exception 'set_child_defaults_/g)).toHaveLength(4);
  expect(migration).toContain("set search_path = ''");
  expect(migration).toMatch(
    /revoke all on function private\.clair_set_child_catalog_default_detail_inputs\(text,text,text\)\s+from public, anon, authenticated, service_role;/,
  );
  // The only orders update lives inside the patched function text.
  expect(migration.match(/update public\.orders/g)).toHaveLength(1);
  expect(migration.indexOf("update public.orders")).toBeGreaterThan(
    migration.indexOf("do $patch$"),
  );
});

test("SQL contract adds a lab set with empty child inputs and always rolls back", () => {
  expect(contract).toContain("clair_save_chart_order_draft_for_chart");
  expect(contract).toContain("'detailInputs', '{}'::jsonb,\n          'detailSchemaVersion', 1");
  expect(contract).toContain("raise exception 'SET_CHILD_DEFAULTS_CONTRACT_ROLLBACK");
  expect(contract).not.toMatch(/^\s*commit\s*;/im);
});
