import { isIsoOperatingDate, parseIsoDateParts } from "@/lib/emr-domain/demo-date";

/**
 * Age label for a patient on `referenceDate` (both `YYYY-MM-DD`).
 * Returns `undefined` when the birth date is missing, unreadable or in the future.
 * A value that is not a full ISO date but starts with a 4-digit year falls back
 * to the year difference, so partial legacy data keeps working.
 */
export function getPatientAgeLabel(
  birthDate: string | undefined,
  referenceDate: string
): string | undefined {
  if (!birthDate || !isIsoOperatingDate(referenceDate)) return undefined;

  if (!isIsoOperatingDate(birthDate)) {
    // A full-length date that is not a real calendar date is bad data, not partial data.
    if (/^\d{4}-\d{2}-\d{2}$/.test(birthDate)) return undefined;

    const birthYear = /^\d{4}/.test(birthDate) ? Number(birthDate.slice(0, 4)) : NaN;
    const referenceYear = Number(referenceDate.slice(0, 4));
    const years = referenceYear - birthYear;

    return Number.isFinite(years) && years >= 0 ? `${years}세` : undefined;
  }

  if (birthDate > referenceDate) return undefined;

  const birth = parseIsoDateParts(birthDate);
  const reference = parseIsoDateParts(referenceDate);
  let totalMonths =
    (reference.year - birth.year) * 12 + reference.month - birth.month;

  if (reference.day < birth.day) totalMonths -= 1;
  if (totalMonths < 0) return undefined;

  const years = Math.floor(totalMonths / 12);
  if (years >= 1) return `${years}세`;

  return totalMonths >= 1 ? `${totalMonths}개월` : "1개월 미만";
}
