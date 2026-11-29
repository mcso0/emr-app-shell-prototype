import { expect, test } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

type ReplayOrder = { set?: string; vals?: Record<string, string> };
type ReplayVisit = { pat: string; at: string; orders: ReplayOrder[] };

const snippet = readFileSync("supabase/snippets/demo-data-pr-004_serum_reference_intervals.sql", "utf8");
// testMasterKey suffix -> [dog low, dog high, cat low, cat high]
const ranges = JSON.parse(/ranges constant jsonb := '(\{[\s\S]*?\})'::jsonb/.exec(snippet)![1]) as Record<string, number[]>;

const serumKeys: Record<string, string> = {
  "ALP 검사": "chem-alp", "ALT 검사": "chem-alt", "BUN 검사": "chem-bun",
  "크레아티닌 검사": "chem-creatinine", "혈당 검사": "chem-glucose", "총단백 검사": "chem-total-protein",
};
// Species of the seed patients that carry abnormal chemistry (CD-P-008 레오, CD-P-023 토리, CD-P-025 복실).
const species: Record<string, "dog" | "cat"> = { "08": "cat", "23": "dog", "25": "dog" };

test("the interval override covers all 33 serum analytes for Cheongdam and rolls back by default", () => {
  expect(Object.keys(ranges)).toHaveLength(33);
  for (const [key, [dogLow, dogHigh, catLow, catHigh]] of Object.entries(ranges)) {
    expect(dogLow, key).toBeLessThan(dogHigh);
    expect(catLow, key).toBeLessThan(catHigh);
  }
  expect(snippet).toContain("w constant text := 'workspace-clair-cheongdam';");
  expect(snippet).toContain("dry constant boolean := true;");
  expect(snippet).toContain("public.clair_save_lab_profile_intervals(");
  // Master data stays as it is: the script only reads the master profile.
  expect(snippet).not.toMatch(/(insert into|update|delete from)\s+master\./i);
});

test("replay input carries the abnormal values the chart text describes", () => {
  const out = mkdtempSync(join(tmpdir(), "cheongdam-replay-lab-"));
  execFileSync("node", ["scripts/demo-data/build-cheongdam-chart-replay.mjs", out, "4"]);
  const visits = readdirSync(out)
    .filter((name) => name.endsWith(".json"))
    .flatMap((name) => JSON.parse(readFileSync(join(out, name), "utf8")) as ReplayVisit[]);

  const withValues = visits.filter((visit) => visit.orders.some((order) => order.vals));
  expect(withValues.map((visit) => `${visit.pat.slice(-2)} ${visit.at.slice(0, 10)}`).sort()).toEqual([
    "08 2026-10-03", "08 2026-10-31", "23 2026-06-24", "23 2026-11-25", "25 2026-08-12",
  ]);
  for (const visit of withValues) {
    const offset = species[visit.pat.slice(-2)] === "dog" ? 0 : 2;
    for (const order of visit.orders) {
      expect(order.vals === undefined || order.set !== undefined, visit.at).toBe(true);
      if (order.set !== "기본 혈청화학 패널") continue;
      for (const [analyte, value] of Object.entries(order.vals ?? {})) {
        const range = ranges[serumKeys[analyte]];
        expect(range, analyte).toBeDefined();
        // Each override is a raised value, above the hospital interval for that species.
        expect(Number(value), `${visit.at} ${analyte}`).toBeGreaterThan(range[offset + 1]);
      }
    }
  }
});
