import { readFileSync } from "node:fs";

import { expect, test } from "@playwright/test";

test("Cheongdam backfill creates auth identities before public users", () => {
  const source = readFileSync(
    "supabase/migrations/20260702142317_cheongdam_realistic_roster_remote_backfill.sql",
    "utf8"
  );

  expect(source.indexOf("insert into auth.users")).toBeLessThan(
    source.indexOf("insert into public.users")
  );
});

// ENGINEERING-DB-PR-004: one-time synthetic rollout data steps whose release is
// published outside migrations. Each guarded block runs unchanged on any
// database that has the release or the clair-demo workspace.
const historicalRolloutDataSteps: Array<[string, string, number]> = [
  ["20260826160000_clinical_master_dispensing_service_review.sql", "78a57bf0-10a8-47db-9ae1-8a8cff79b2c4", 1],
  ["20260826190000_clinical_master_dispensing_service_review_pricing.sql", "78a57bf0-10a8-47db-9ae1-8a8cff79b2c4", 2],
  ["20260826200000_clinical_master_dispensing_master_presets.sql", "78a57bf0-10a8-47db-9ae1-8a8cff79b2c4", 3],
  ["20260826202000_clinical_master_dispensing_preset_frequency_normalization.sql", "78a57bf0-10a8-47db-9ae1-8a8cff79b2c4", 2],
  ["20260826235500_clinical_master_dispensing_catalog_human_names.sql", "78a57bf0-10a8-47db-9ae1-8a8cff79b2c4", 2],
  ["20260831064944_clinical_master_order_execution_presets.sql", "78a57bf0-10a8-47db-9ae1-8a8cff79b2c4", 2],
  ["20260901131810_clinical_master_beta_order_activation.sql", "647629e9-41fe-4d75-a572-99f34bf428ea", 1],
];

test("historical rollout data steps skip only when both the release and clair-demo are absent", () => {
  for (const [file, releaseId, guardedBlocks] of historicalRolloutDataSteps) {
    const source = readFileSync(`supabase/migrations/${file}`, "utf8");
    const guards = source.match(
      new RegExp(
        `if not exists \\(\\s*select 1 from master\\.master_releases fresh_release\\s*` +
          `where fresh_release\\.id = '${releaseId}'::uuid\\s*\\) and not exists \\(\\s*` +
          `select 1 from public\\.workspaces fresh_workspace\\s*` +
          `where fresh_workspace\\.id = 'clair-demo'\\s*\\) then`,
        "g"
      )
    );

    expect(guards?.length ?? 0, file).toBe(guardedBlocks);
  }
});

test("seed writes legacy orders before their chart notes and assignees", () => {
  const seed = readFileSync("supabase/seed.sql", "utf8");
  const positions = (pattern: RegExp) =>
    [...seed.matchAll(pattern)].map((match) => match.index ?? -1);
  const orders = positions(/^insert into public\.orders \(/gm);
  const notes = positions(/^insert into public\.soap_notes \(/gm);
  const workItems = seed.indexOf("insert into public.order_fulfillment_work_items (");
  const assignees = seed.indexOf("set current_assignee_user_id = assignee.user_id::uuid");

  expect(orders).toHaveLength(2);
  expect(notes).toHaveLength(2);
  notes.forEach((note, index) => expect(note).toBeGreaterThan(orders[index]));
  expect(assignees).toBeGreaterThan(workItems);
});
