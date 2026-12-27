import { expect, it } from "vitest";

import {
  formatOrderEventMeta,
  formatOrderChangeMoment,
  formatOrderEventTime,
  formatOrderFrequency,
  formatOrderHistoryTime,
  formatOrderQuantity,
  formatOrderUnit,
  getOrderFieldLabel,
} from "@/lib/clinical/order-display-format";
import { formatQuantityChange, formatQuantityDifference, getQuantityDifference } from "@/features/fulfillment/order-change-summary";

it("uses one field name across chart, instructions and history", () => {
  expect(getOrderFieldLabel("frequency")).toBe("빈도");
  expect(getOrderFieldLabel("dose")).toBe("1회 용량");
  expect(getOrderFieldLabel("unknownField", "기타")).toBe("기타");
});

it("shows frequency codes in upper case", () => {
  expect(formatOrderFrequency("bid")).toBe("BID");
  expect(formatOrderFrequency("TID")).toBe("TID");
  expect(formatOrderFrequency("q8h")).toBe("Q8H");
  expect(formatOrderFrequency("once")).toBe("1회");
  expect(formatOrderFrequency("하루 두 번")).toBe("하루 두 번");
  expect(formatOrderFrequency("—")).toBe("—");
});

it("keeps the unit with every quantity", () => {
  expect(formatOrderUnit("tablet")).toBe("TAB");
  expect(formatOrderUnit("ml")).toBe("mL");
  expect(formatOrderQuantity(60, "tablet")).toBe("60 TAB");
  expect(formatOrderQuantity("90", "TAB")).toBe("90 TAB");
  expect(formatOrderQuantity("90", "")).toBe("90");
  expect(formatOrderQuantity("", "TAB")).toBe("—");
});

it("formats event times as HH:mm today and MM.DD HH:mm on other days", () => {
  const now = new Date("2026-12-16T16:00:00+09:00");
  expect(formatOrderEventTime("2026-12-16T06:57:59Z", now)).toBe("15:57");
  expect(formatOrderEventTime("2026-12-15T15:57:00+09:00", now)).toBe("12.15 15:57");
  expect(formatOrderEventTime("2025-12-15T09:05:00+09:00", now)).toBe("2025.12.15 09:05");
  expect(formatOrderEventTime("not a date", now)).toBe("");
  expect(formatOrderEventMeta("송민재", "2026-12-16T06:57:59Z", now)).toBe("송민재 · 15:57");
  expect(formatOrderEventMeta(null, "2026-12-16T00:05:00+09:00", now)).toBe("00:05");
});

it("says when an order was changed by the time that has passed", () => {
  const now = new Date("2026-11-27T10:52:30+09:00");
  const moment = (at: string, dayNamed?: boolean) => formatOrderChangeMoment(at, "수정 요청", { now, dayNamed });
  expect(moment("2026-11-27T10:52:00+09:00")).toBe("방금 전 수정 요청 · 10:52");
  expect(moment("2026-11-27T10:53:00+09:00")).toBe("방금 전 수정 요청 · 10:53");
  expect(moment("2026-11-27T10:51:30+09:00")).toBe("1분 전 수정 요청 · 10:51");
  expect(moment("2026-11-27T09:52:31+09:00")).toBe("59분 전 수정 요청 · 09:52");
  expect(moment("2026-11-27T09:52:30+09:00")).toBe("오늘 09:52 수정 요청");
  expect(moment("2026-11-26T23:59:00+09:00")).toBe("어제 23:59 수정 요청");
  expect(moment("2026-11-25T10:52:00+09:00")).toBe("11월 25일 10:52 수정 요청");
  expect(moment("2025-11-27T10:52:00+09:00")).toBe("2025년 11월 27일 10:52 수정 요청");
  // Under a day heading only the last hour is worded; the day is not repeated.
  expect(moment("2026-11-27T10:47:00+09:00", true)).toBe("5분 전 수정 요청 · 10:47");
  expect(moment("2026-11-26T10:52:00+09:00", true)).toBe("10:52 수정 요청");
  expect(moment("not a date")).toBe("");
});

it("splits a history time into its day and clock time", () => {
  expect(formatOrderHistoryTime("2026-12-16T06:57:59Z")).toEqual({ day: "2026년 12월 16일", time: "15:57" });
  expect(formatOrderHistoryTime("2025-11-07T16:00:00Z")).toEqual({ day: "2025년 11월 8일", time: "01:00" });
});

it("shows how much a quantity changed only when the numbers compare", () => {
  expect(formatQuantityChange("3.22 TAB", "2.47 TAB")).toBe("3.22 → 2.47 TAB");
  expect(formatQuantityDifference("3.22 TAB", "2.47 TAB")).toBe("-0.75 TAB");
  expect(getQuantityDifference("3.22 TAB", "2.47 TAB")).toBe("-0.75");
  expect(formatQuantityDifference("60 TAB", "90 TAB")).toBe("+30 TAB");
  expect(formatQuantityDifference("0.1", "0.3")).toBe("+0.2");
  expect(formatQuantityDifference("3 TAB", "5 mL")).toBe("");
  expect(formatQuantityDifference("없음", "5 TAB")).toBe("");
  expect(formatQuantityDifference("0.5~1 TAB", "1 TAB")).toBe("");
});
