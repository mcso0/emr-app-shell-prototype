/**
 * One set of order field names and value formats for every screen that shows
 * order details: chart Plan/Order, dispensing/treatment instructions, lab and
 * imaging. Screens read labels and formatted values from here instead of
 * keeping their own label tables, so the same field reads the same everywhere.
 */

/** Screen names for order detail fields, keyed by detail input or display key. */
export const orderFieldLabels = {
  dose: "1회 용량",
  doseUnit: "용량 단위",
  frequency: "빈도",
  durationDays: "일수",
  days: "일수",
  doseCount: "회분",
  totalQuantity: "총량",
  totalQuantityUnit: "총량 단위",
  requestQuantity: "요청 조제량",
  route: "투여 경로",
  administrationRoute: "투여 경로",
  medicationInstruction: "복용 시점",
  medicationGuide: "복용 시점",
  storageMethod: "보관",
  storage: "보관",
  guardianNote: "보호자 전달 메모",
  instruction: "지시사항",
  note: "지시사항",
} as const satisfies Record<string, string>;

export type OrderFieldLabelKey = keyof typeof orderFieldLabels;

export function getOrderFieldLabel(key: string, fallback?: string) {
  return (orderFieldLabels as Record<string, string>)[key] ?? fallback ?? key;
}

const frequencyLabels: Readonly<Record<string, string>> = {
  once: "1회",
  sid: "SID",
  bid: "BID",
  tid: "TID",
  qid: "QID",
  prn: "PRN",
  custom: "직접 입력",
};

/** Frequency codes are shown in upper case (BID, not bid). */
export function formatOrderFrequency(code: string | null | undefined) {
  const trimmed = code?.trim() ?? "";
  if (!trimmed) return "";
  const known = frequencyLabels[trimmed.toLowerCase()];
  if (known) return known;
  // Other short Latin codes such as q8h or eod follow the same upper-case rule.
  return /^[a-z][a-z0-9]{1,5}$/i.test(trimmed) ? trimmed.toUpperCase() : trimmed;
}

const unitLabels: Readonly<Record<string, string>> = {
  mg: "mg",
  "mg/kg": "mg/kg",
  ml: "mL",
  "ml/kg": "mL/kg",
  g: "g",
  kg: "kg",
  tablet: "TAB",
  tab: "TAB",
  t: "TAB",
  capsule: "CAP",
  cap: "CAP",
  drop: "DROPS",
  spray: "SPRAY",
  pipette: "PIP",
  application: "APPL",
  vial: "VIAL",
  sachet: "PKT",
  bottle: "BOT",
  applicator: "AP",
  syringe: "SYR",
  tube: "TUBE",
};

/** Unit codes such as tablet or ml shown as TAB or mL. */
export function formatOrderUnit(unit: string | null | undefined) {
  const trimmed = unit?.trim() ?? "";
  if (!trimmed) return "";
  return unitLabels[trimmed.toLowerCase()] ?? trimmed;
}

/** A quantity always carries its unit when one is known: "60 TAB". */
export function formatOrderQuantity(
  value: string | number | null | undefined,
  unit: string | null | undefined,
  empty = "—",
) {
  const amount = typeof value === "number" ? (Number.isFinite(value) ? String(value) : "") : value?.trim() ?? "";
  if (!amount || amount === "—") return empty;
  const label = formatOrderUnit(unit);
  return label && label !== "—" ? `${amount} ${label}` : amount;
}

const OPERATING_TIME_ZONE = "Asia/Seoul";

function seoulParts(date: Date) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: OPERATING_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find(part => part.type === type)?.value ?? "00";
  return { year: get("year"), month: get("month"), day: get("day"), hour: get("hour"), minute: get("minute") };
}

/**
 * Time of a recorded event (edit, status change, record) in one format:
 * today "15:57", another day this year "12.15 15:57", another year
 * "2025.12.15 15:57". Times are read in the hospital's time zone.
 */
export function formatOrderEventTime(
  value: string | number | Date | null | undefined,
  now: Date = new Date(),
) {
  if (value === null || value === undefined || value === "") return "";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const at = seoulParts(date);
  const today = seoulParts(now);
  const time = `${at.hour}:${at.minute}`;
  if (at.year !== today.year) return `${at.year}.${at.month}.${at.day} ${time}`;
  if (at.month !== today.month || at.day !== today.day) return `${at.month}.${at.day} ${time}`;
  return time;
}

/**
 * Day and time of a history entry, kept apart because a history names each day
 * once: { day: "2026년 11월 27일", time: "10:52" }.
 */
export function formatOrderHistoryTime(value: string | number | Date) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return { day: "", time: "" };
  const at = seoulParts(date);
  return { day: `${at.year}년 ${Number(at.month)}월 ${Number(at.day)}일`, time: `${at.hour}:${at.minute}` };
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

/**
 * When an order was changed, as a sentence that follows the time passed:
 * "방금 전 수정 요청 · 10:52", "5분 전 수정 요청 · 10:52", then from one hour on
 * "오늘 10:52 수정 요청", "어제 10:52 수정 요청", "11월 27일 10:52 수정 요청" and
 * "2025년 11월 27일 10:52 수정 요청". Under a heading that already names the day
 * (`dayNamed`) the later forms are just "10:52 수정 요청".
 */
export function formatOrderChangeMoment(
  value: string | number | Date | null | undefined,
  action: string,
  { now = new Date(), dayNamed = false }: { now?: Date; dayNamed?: boolean } = {},
) {
  if (value === null || value === undefined || value === "") return "";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const at = seoulParts(date);
  const time = `${at.hour}:${at.minute}`;
  const elapsed = now.getTime() - date.getTime();
  // A device clock slightly behind the server's still reads "방금 전".
  if (Math.abs(elapsed) < HOUR) {
    return `${elapsed < MINUTE ? "방금 전" : `${Math.floor(elapsed / MINUTE)}분 전`} ${action} · ${time}`;
  }
  if (dayNamed) return `${time} ${action}`;
  const isSameDay = (other: ReturnType<typeof seoulParts>) =>
    at.year === other.year && at.month === other.month && at.day === other.day;
  const today = seoulParts(now);
  const day = isSameDay(today) ? "오늘"
    : isSameDay(seoulParts(new Date(now.getTime() - 24 * HOUR))) ? "어제"
    : `${at.year === today.year ? "" : `${at.year}년 `}${Number(at.month)}월 ${Number(at.day)}일`;
  return `${day} ${time} ${action}`;
}

/** "송민재 · 15:57" style meta line for who did something and when. */
export function formatOrderEventMeta(
  actorName: string | null | undefined,
  value: string | number | Date | null | undefined,
  now?: Date,
) {
  return [actorName?.trim(), formatOrderEventTime(value, now)].filter(Boolean).join(" · ");
}
