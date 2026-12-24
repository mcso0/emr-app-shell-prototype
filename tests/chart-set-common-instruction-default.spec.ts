import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";

const chartModule = readFileSync("src/features/chart/module.tsx", "utf8");

test("a set added from the catalog starts with no common instruction", () => {
  // The set parent's instruction is saved and shown on every child in the
  // dispensing/lab/imaging work sheets, so a developer placeholder must not
  // be used as its starting value.
  expect(chartModule).not.toContain("서버 preview에서 확인합니다");
  expect(chartModule).toMatch(
    /function getCatalogCandidateInstruction\([^)]*\) \{[\s\S]{0,300}if \(row\.rowType === "set"\) return undefined;/,
  );
});
