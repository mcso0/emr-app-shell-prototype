import {
  formatOperatingShortTime,
  formatShortOperatingDate,
  getOperatingDateFromIso,
  isIsoOperatingDate,
} from "@/lib/emr-domain/demo-date";

// Billing timestamps arrive as ISO instants (often UTC). Display them on the
// Asia/Seoul operating clock; a plain YYYY-MM-DD operating date stays as is.
export function formatBillingShortDate(dateTime?: string) {
  if (!dateTime) return "-";
  const operatingDate = isIsoOperatingDate(dateTime)
    ? dateTime
    : getOperatingDateFromIso(dateTime);

  return operatingDate ? formatShortOperatingDate(operatingDate) : "-";
}

export function formatBillingShortDateTime(dateTime?: string) {
  if (!dateTime) return "-";
  if (isIsoOperatingDate(dateTime)) return formatShortOperatingDate(dateTime);
  const operatingDate = getOperatingDateFromIso(dateTime);

  return operatingDate
    ? `${formatShortOperatingDate(operatingDate)} ${formatOperatingShortTime(dateTime)}`
    : "-";
}
