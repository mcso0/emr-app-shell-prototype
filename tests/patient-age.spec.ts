import { expect, test } from "@playwright/test";

import { getPatientDisplayAge } from "../src/features/reception/data";
import { getPatientAgeLabel } from "../src/lib/emr-domain/patient-age";
import type { Patient } from "../src/types/emr-domain";

test("patient age counts full years until the birthday", () => {
  expect(getPatientAgeLabel("2016-12-22", "2026-11-29")).toBe("9세");
  expect(getPatientAgeLabel("2016-12-22", "2026-12-21")).toBe("9세");
  expect(getPatientAgeLabel("2016-12-22", "2026-12-22")).toBe("10세");
  expect(getPatientAgeLabel("2016-12-22", "2027-01-01")).toBe("10세");
  expect(getPatientAgeLabel("2016-02-10", "2026-11-29")).toBe("10세");
});

test("patient age uses months under one year", () => {
  expect(getPatientAgeLabel("2026-05-29", "2026-11-29")).toBe("6개월");
  expect(getPatientAgeLabel("2025-12-30", "2026-11-29")).toBe("10개월");
  expect(getPatientAgeLabel("2025-11-30", "2026-11-29")).toBe("11개월");
  expect(getPatientAgeLabel("2025-11-29", "2026-11-29")).toBe("1세");
  expect(getPatientAgeLabel("2026-11-15", "2026-11-29")).toBe("1개월 미만");
  expect(getPatientAgeLabel("2026-11-29", "2026-11-29")).toBe("1개월 미만");
});

test("patient age handles a Feb-29 birthday on a non-leap year", () => {
  expect(getPatientAgeLabel("2020-02-29", "2026-02-28")).toBe("5세");
  expect(getPatientAgeLabel("2020-02-29", "2026-03-01")).toBe("6세");
});

test("patient age returns undefined for future or unreadable dates", () => {
  expect(getPatientAgeLabel("2026-12-01", "2026-11-29")).toBeUndefined();
  expect(getPatientAgeLabel("2027", "2026-11-29")).toBeUndefined();
  expect(getPatientAgeLabel("not-a-date", "2026-11-29")).toBeUndefined();
  expect(getPatientAgeLabel("2026-13-40", "2026-11-29")).toBeUndefined();
  expect(getPatientAgeLabel(undefined, "2026-11-29")).toBeUndefined();
  expect(getPatientAgeLabel("", "2026-11-29")).toBeUndefined();
});

test("patient age falls back to the year difference for partial data", () => {
  expect(getPatientAgeLabel("2018", "2026-11-29")).toBe("8세");
  expect(getPatientAgeLabel("2018-05", "2028-01-01")).toBe("10세");
});

test("getPatientDisplayAge follows the reference date", () => {
  const patient = createPatient({ birthDate: "2016-12-22" });

  expect(getPatientDisplayAge(patient, "2026-11-29")).toBe("9세");
  expect(getPatientDisplayAge(patient, "2026-12-22")).toBe("10세");
});

test("getPatientDisplayAge keeps estimated text and unknown fallbacks", () => {
  expect(
    getPatientDisplayAge(
      createPatient({ birthDate: "2016-12-22", estimatedAgeText: "6세 추정" }),
      "2026-11-29",
    ),
  ).toBe("6세 추정");
  expect(getPatientDisplayAge(createPatient({}), "2026-11-29")).toBe("나이 미상");
  expect(getPatientDisplayAge(createPatient({ birthDate: "2099-01-01" }), "2026-11-29")).toBe(
    "나이 미상",
  );
});

function createPatient(overrides: Partial<Patient>): Patient {
  return {
    id: "patient-age-check",
    patientNo: "P-000001",
    workspaceId: "workspace-age-check",
    name: "나이확인",
    species: "dog",
    sex: "male",
    handlingCautionLocked: false,
    status: "active",
    createdAt: "2026-01-01T00:00:00+09:00",
    updatedAt: "2026-01-01T00:00:00+09:00",
    ...overrides,
  };
}
