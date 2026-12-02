import { expect, it } from "vitest";

import {
  formatCompactKoreanOperatingDateLabel,
  formatKoreanOperatingDateLabel,
} from "@/lib/emr-domain/demo-date";

// The weekday of a calendar date must not depend on the time zone of the machine,
// or the server and the browser render different text (React #418 on /design-system/components).
it("gives the weekday of the calendar date in any time zone", () => {
  expect(formatKoreanOperatingDateLabel("2026-12-02")).toBe("26.12.02 (수)");
  expect(formatCompactKoreanOperatingDateLabel("2027-01-08")).toBe("27.01.08(금)");
});
