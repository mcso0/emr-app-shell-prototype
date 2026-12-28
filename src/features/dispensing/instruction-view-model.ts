import { isPendingFulfillmentRerequest } from "../fulfillment/rerequest";
import { getClinicalOrderFieldSchema } from "@/features/chart/order-execution-domain";
import { formatPlanOrderTableUnit } from "@/features/chart/chart-order-table-presentation";
import { formatOrderFrequency, formatOrderQuantity, formatOrderUnit, getOrderFieldLabel, orderFieldLabels } from "@/lib/clinical/order-display-format";
import { getDispenseRequestCourseQuantity, getDispenseRequestUnit } from "@/features/chart/dispense-request-quantity";
import type {
  InstructionDocument,
  InstructionItem,
} from "@/features/fulfillment/instruction-contract";

import type { OrderRerequestChange, TaskInstructionReview } from "@/features/fulfillment/task-instruction-review-contract";
import { splitOrderChangeReason } from "@/features/fulfillment/order-change-summary";

const objectAt = (value: unknown, key: string): Record<string, unknown> | undefined => {
  const next = value && typeof value === "object" ? (value as Record<string, unknown>)[key] : undefined;
  return next && typeof next === "object" && !Array.isArray(next) ? (next as Record<string, unknown>) : undefined;
};

/** English product name from the order's dispensing lineage (master product), when it adds to the item name. */
export function getProductName(source: unknown, itemName: string): string | undefined {
  const lineage = objectAt(objectAt(source, "dispensingLineage"), "dispensingProfileSnapshot");
  const reference = objectAt(objectAt(source, "dispensingAuthoritySnapshot"), "productReference");
  const name = [lineage?.englishProductName, reference?.productName].find(
    (value): value is string => typeof value === "string" && value.trim() !== "",
  )?.trim();
  return name && name !== itemName.trim() ? name : undefined;
}

export type InstructionViewItem = {
  id: string;
  name: string;
  /** Licensed (English) product name, shown beside the Korean item name when it differs. */
  productName?: string;
  dose: string;
  doseUnit: string;
  frequency: string;
  days: string;
  /** 회분: how many times the whole course is given (7일 BID = 14). */
  doseCount: string;
  total: string;
  totalUnit: string;
  route: string;
  medicationGuide: string;
  storage: string;
  note: string;
  planSummary?: string;
  setInstruction?: string;
  hasExecution?: boolean;
  hasResult?: boolean;
  status: InstructionItem["status"];
  assignees: string[];
  change: "added" | "modified" | "existing";
  canAssign: boolean;
  canComplete: boolean;
  /** A completed item the user may put back in progress. */
  canReopen?: boolean;
  previous?: Partial<InstructionViewItem>;
};
export type InstructionViewOrder = {
  id: string;
  name: string;
  kind: "조제" | "처치";
  set: boolean;
  status: "requested" | "in_progress" | "completed" | "cancelled";
  items: InstructionViewItem[];
};
export type InstructionViewEvent = {
  id: string;
  orderId: string;
  at: string;
  actor: string;
  changes: { itemId: string; field: string; before: string; after: string }[];
};
export type InstructionViewAction = {
  type: "assign" | "complete" | "reopen";
  itemId?: string;
  assignees?: string[];
};

export { isPendingFulfillmentRerequest } from "../fulfillment/rerequest";

export function hasPendingInstructionRerequest(document: InstructionDocument) {
  return document.items.some((item) => isPendingFulfillmentRerequest(item.status, item.attemptNo, item.assigneeId));
}

export function isAssignedInstructionRerequest(document: InstructionDocument) {
  return !document.finalized && !document.pauseReason && Boolean(document.firstStartedAt && document.mainAssigneeId)
    && document.items.some(item => item.attemptNo > 1 && item.status === "requested");
}

export function isWaitingInstruction(document: InstructionDocument) {
  if (document.finalized || !document.items.length) return false;
  if (document.items.every((item) => item.status === "requested")) return true;
  if (document.mainAssigneeId) return false;

  const unfinished = document.items.filter(
    (item) => !["completed", "cancelled", "returned"].includes(item.status),
  );
  return unfinished.some((item) => item.status === "paused") &&
    unfinished.every((item) => !item.assigneeId && (item.status === "requested" || item.status === "paused"));
}

export function getInstructionStatusLabel(document: InstructionDocument) {
  if (document.finalized) return "완료";
  if (document.pauseReason) return "일시중지";
  if (hasPendingInstructionRerequest(document)) return "재요청";
  const active = document.items.filter((item) => item.status !== "cancelled");
  if (!active.length) return "취소";
  if (active.every((item) => item.status === "returned")) return "반려";
  if (active.every((item) => item.status === "requested")) return "대기중";
  if (active.every((item) => item.status === "paused")) return "일시중지";
  return "진행중";
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}
function text(...values: unknown[]) {
  for (const value of values) {
    if (Array.isArray(value) && value.every((item) => typeof item === "string"))
      return value.join(", ");
    if (typeof value === "number" && Number.isFinite(value))
      return String(value);
    if (typeof value === "string" && value.trim()) return value;
  }
  return "—";
}

const dailyDoseCounts: Record<string, number> = { sid: 1, bid: 2, tid: 3, qid: 4 };

/**
 * Total administrations of the course. The saved calculation wins; an order without one follows the
 * same rule as the server. PRN and custom frequencies have no count unless one was prescribed.
 */
function getCourseDoseCount(inputs: Record<string, unknown>, calculation: Record<string, unknown>): number | null {
  const saved = [calculation.totalOccurrences, inputs.totalOccurrences, inputs.maximumAuthorizedCount]
    .find((value): value is number => typeof value === "number" && Number.isFinite(value) && value > 0);
  if (saved !== undefined) return saved;
  const frequency = String(inputs.frequency ?? "").trim().toLowerCase();
  if (frequency === "once") return 1;
  const daily = dailyDoseCounts[frequency];
  const days = inputs.durationDays;
  return daily && typeof days === "number" && days > 0 ? days * daily : null;
}

const treatmentPlanValueLabels: Record<string, Record<string, string>> = {
  procedureCountUnit: { session: "회", site: "부위", tooth: "치아", specimen: "검체", load: "적재 회차" },
  administrationPolicy: { not_applicable: "해당 없음", separate_medication_order: "별도 약품 오더 연결", direct_quantity: "재료·용액 사용량 직접 계획" },
};

/** Words for the coded values of a treatment plan, such as session → 회. */
export const formatTreatmentPlanValue = (key: string, value: string) => treatmentPlanValueLabels[key]?.[value] ?? value;

/** Display saved instructions and the canonical course request. */
function displayFields(
  plan: Record<string, unknown>,
  source: Record<string, unknown>,
  note: string,
  queueType: "dispensing" | "treatment",
) {
  const inputs = record(plan.detailInputs ?? source.detailInputs);
  const calculation = record(
    plan.calculationOutputs ?? source.calculationOutputs,
  );
  const requestQuantity = queueType === "dispensing" ? getDispenseRequestCourseQuantity(calculation) : null;
  const requestUnit = requestQuantity === null ? null : getDispenseRequestUnit(calculation);
  // Explicit instructions, memos and treatment quantities belong here. Internal
  // calculation selectors and identifiers stay in the persisted plan.
  const instructionKeys = new Set(queueType === "dispensing"
    ? ["taperSchedule", "compoundNote", "guardianNote"]
    : ["method", "site", "schedule", "plannedRoute", "deviceProtocol",
      "observationDomains", "stagedInstructions", "exceptions", "administeredAmount",
      "plannedProcedureCount", "procedureCountUnit", "plannedAmount", "plannedAmountUnit",
      "measurementUnit", "administrationPolicy", "productReference"]);
  const schema = getClinicalOrderFieldSchema(
    queueType,
    typeof plan.detailSchemaVersion === "number"
      ? plan.detailSchemaVersion
      : typeof source.detailSchemaVersion === "number"
        ? source.detailSchemaVersion
        : undefined,
  );
  const detailLines =
    schema?.fields
      .filter(
        (field) =>
          instructionKeys.has(field.key) && text(inputs[field.key]) !== "—",
      )
      .map((field) => `${field.label}: ${formatTreatmentPlanValue(field.key, text(inputs[field.key]))}`) ?? [];
  return {
    dose: text(inputs.dose),
    doseUnit: text(formatOrderUnit(text(inputs.doseUnit))),
    frequency: formatOrderFrequency(text(inputs.frequency)),
    days: text(inputs.durationDays),
    doseCount: text(queueType === "dispensing" ? getCourseDoseCount(inputs, calculation) : null),
    total: text(
      requestQuantity,
      inputs.totalQuantity,
      calculation.plannedPracticalTotalQuantity,
      calculation.totalRequiredDispenseQuantity,
    ),
    totalUnit: text(formatPlanOrderTableUnit(requestUnit), inputs.totalQuantityUnit, calculation.dispenseUnit),
    route: text(inputs.route, inputs.administrationRoute),
    medicationGuide: text(inputs.medicationInstruction),
    storage: text(inputs.storageMethod),
    planSummary: detailLines[0],
    note: [note.trim() ? `오더별 지시: ${note}` : "", ...detailLines].filter(Boolean).join("\n"),
  };
}
const fields = [
  "dose",
  "doseUnit",
  "frequency",
  "days",
  "total",
  "totalUnit",
  "route",
  "medicationGuide",
  "storage",
  "note",
] as const;

export function createInstructionView(document: InstructionDocument) {
  const names: Record<string, string> = {};
  const readOnly = Boolean(document.pauseReason) || isAssignedInstructionRerequest(document);
  const events: InstructionViewEvent[] = [];
  const orderedChanges = [...document.changes].sort(
    (a, b) =>
      a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id),
  );
  const items = document.items.map((item): InstructionViewItem => {
    if (item.assigneeId) names[item.assigneeId] = item.assigneeName ?? "담당자";
    const current = displayFields(
      item.plan,
      item.sourceSnapshot,
      item.instruction,
      document.queueType,
    );
    const previous: Partial<InstructionViewItem> = {};
    for (const change of orderedChanges.filter(
      (change) => change.orderId === item.orderId,
    )) {
      const before = displayFields(
        change.before,
        {},
        text(change.before.instruction) === "—"
          ? ""
          : text(change.before.instruction),
        document.queueType,
      );
      const after = displayFields(
        change.after,
        {},
        text(change.after.instruction) === "—"
          ? ""
          : text(change.after.instruction),
        document.queueType,
      );
      const changes = fields
        .filter((field) => before[field] !== after[field])
        .map((field) => {
          // Show the latest actual change for each field, even after several edits.
          if (after[field] === current[field]) previous[field] = before[field];
          else delete previous[field];
          return {
            itemId: item.id,
            field,
            before: before[field],
            after: after[field],
          };
        });
      // 회분 follows from 일수 and 빈도: the table marks it, the history lists only what was edited.
      if (before.doseCount !== after.doseCount) {
        if (after.doseCount === current.doseCount) previous.doseCount = before.doseCount;
        else delete previous.doseCount;
      }
      if (changes.length) {
        names[change.id] = change.actorName ?? "작성자 정보 없음";
        events.push({
          id: change.id,
          orderId: document.rootOrderId,
          at: change.createdAt,
          actor: change.id,
          changes,
        });
      }
    }
    if (Object.keys(previous).every((field) => field === "doseCount")) delete previous.doseCount;
    return {
      ...current,
      setInstruction: document.isSet ? document.instruction : undefined,
      hasExecution: item.resultRequired || item.hasResult,
      hasResult: item.hasResult,
      id: item.id,
      name: item.name,
      productName: getProductName(item.sourceSnapshot, item.name),
      status: item.status,
      assignees: item.assigneeId ? [item.assigneeId] : [],
      change: Object.keys(previous).length
        ? "modified"
        : item.attemptNo === 1 && item.status === "requested"
          ? "added"
          : "existing",
      canAssign: !readOnly && item.canAssign,
      canComplete: !readOnly && item.canComplete,
      canReopen: !readOnly && item.status === "completed" && item.canReopen,
      previous,
    };
  });
  if (document.isSet)
    for (const change of orderedChanges.filter(
      (change) =>
        change.orderId === document.rootOrderId &&
        "instruction" in change.after,
    )) {
      names[change.id] = change.actorName ?? "작성자 정보 없음";
      events.push({
        id: change.id,
        orderId: document.rootOrderId,
        at: change.createdAt,
        actor: change.id,
        changes: [
          {
            itemId: document.rootOrderId,
            field: "instruction",
            before: String(change.before.instruction ?? ""),
            after: String(change.after.instruction ?? ""),
          },
        ],
      });
    }
  const order: InstructionViewOrder = {
    id: document.rootOrderId,
    name: document.name,
    kind: document.queueType === "dispensing" ? "조제" : "처치",
    set: document.isSet,
    status: document.finalized
      ? "completed"
      : items.every((item) => item.status === "cancelled")
        ? "cancelled"
        : "in_progress",
    items,
  };
  return { orders: [order], events, names };
}

const routeLabels: Record<string, string> = {
  PO: "경구",
  topical: "외용",
  ophthalmic: "점안",
  otic: "점이",
};
const storageLabels: Record<string, string> = {
  room_temp: "실온",
  room_temp_light_protected: "실온·차광",
  refrigerated: "냉장",
  refrigerated_light_protected: "냉장·차광",
};

export const formatInstructionValue = (k: string, v: unknown) =>
    k === "medicationGuide"
      ? {
          before_meal: "식전",
          after_meal: "식후",
          with_meal: "식사와 함께",
          any_time: "시간 무관",
        }[String(v)] || String(v)
      : k === "route"
        ? routeLabels[String(v)] || String(v)
        : k === "storage"
          ? storageLabels[String(v)] || String(v)
          : String(v ?? "없음");

/** Field names of the instruction columns, from the shared order display module; 조제량 단위 (#11) has no shared key. */
export function getInstructionFieldLabels(kind: InstructionViewOrder["kind"]): Record<string, string> {
  const dispensing = kind === "조제";
  return {
    dose: orderFieldLabels.dose,
    doseUnit: orderFieldLabels.doseUnit,
    total: dispensing ? orderFieldLabels.requestQuantity : orderFieldLabels.totalQuantity,
    totalUnit: dispensing ? "조제량 단위" : orderFieldLabels.totalQuantityUnit,
    frequency: orderFieldLabels.frequency,
    days: orderFieldLabels.days,
    doseCount: orderFieldLabels.doseCount,
    route: orderFieldLabels.route,
    // 식전·식후, not the guardian memo in the expanded row. This table calls it 복약지도, a word for medicine only.
    medicationGuide: dispensing ? "복약지도" : orderFieldLabels.medicationGuide,
    storage: orderFieldLabels.storage,
    note: orderFieldLabels.note,
  };
}

/**
 * What was ordered, in the order, names and formats of the instruction columns, for places that
 * show the same order without the table. A quantity carries its unit; an empty value reads "—".
 */
export function getInstructionValueRows(
  item: Pick<InstructionViewItem, "days" | "frequency" | "doseCount" | "dose" | "doseUnit" | "total" | "totalUnit" | "medicationGuide" | "storage">,
  kind: InstructionViewOrder["kind"],
): { field: string; label: string; value: string }[] {
  const labels = getInstructionFieldLabels(kind);
  const values: [string, string][] = [
    // 처치 orders have no 일수 or 회분.
    ...(kind === "조제" ? [["days", item.days] satisfies [string, string]] : []),
    ["frequency", item.frequency],
    ...(kind === "조제" ? [["doseCount", item.doseCount] satisfies [string, string]] : []),
    ["dose", formatOrderQuantity(item.dose, item.doseUnit)],
    ["total", formatOrderQuantity(item.total, item.totalUnit)],
    ["medicationGuide", formatInstructionValue("medicationGuide", item.medicationGuide)],
    ["storage", formatInstructionValue("storage", item.storage)],
  ];
  return values.map(([field, value]) => ({ field, label: labels[field], value }));
}

/** The planned values of a confirmed order, read the same way as on its instruction. Unset values are left out. */
export function getPlanInstructionRows(planSnapshot: Record<string, unknown>, queueType: "dispensing" | "treatment") {
  const item = displayFields(planSnapshot, {}, "", queueType);
  const rows = getInstructionValueRows(item, queueType === "dispensing" ? "조제" : "처치");
  const inputs = record(planSnapshot.detailInputs);
  // The prescribed total is worth a line only when the amount to prepare differs from it.
  const prescribed = formatOrderQuantity(text(inputs.totalQuantity), text(inputs.totalQuantityUnit));
  if (queueType === "dispensing" && text(inputs.totalQuantity) !== item.total) {
    rows.push({ field: "totalQuantity", label: orderFieldLabels.totalQuantity, value: prescribed });
  }
  rows.push({ field: "route", label: orderFieldLabels.route, value: formatInstructionValue("route", item.route) });
  return rows.filter(row => row.value !== "—");
}

/** An order as tab-separated rows, so it pastes into a message or a spreadsheet. Columns no item uses are left out. */
export function formatInstructionCopyText(order: Pick<InstructionViewOrder, "name" | "kind" | "items">) {
  const rows = order.items.map(item => [
    { label: "항목", value: item.name },
    ...getInstructionValueRows(item, order.kind),
    { label: orderFieldLabels.note, value: item.note.replace(/\s*\n\s*/g, " / ").trim() || "—" },
  ]);
  const used = (rows[0] ?? []).map((_, index) => index).filter(index => rows.some(row => row[index].value !== "—"));
  return [
    order.name,
    ...(rows.length ? [used.map(index => rows[0][index].label).join("\t")] : []),
    ...rows.map(row => used.map(index => row[index].value).join("\t")),
  ].join("\n");
}

const dispensingChangeLabels: Record<string, string> = {
  // A change notice stands apart from the table, so a frequency says what it is the frequency of.
  frequency: "복용 빈도",
  instruction: orderFieldLabels.instruction,
  memo: "메모",
  administrationTiming: "복용 시점",
  totalOccurrences: "총 시행 횟수",
  maximumAuthorizedCount: "최대 허용 횟수",
};

function dispensingChangeValue(field: string, value: unknown) {
  if (typeof value === "boolean") return value ? "예" : "아니요";
  const formatted = text(value);
  if (field === "frequency") return formatOrderFrequency(formatted);
  if (field === "doseUnit" || field === "totalQuantityUnit") return text(formatOrderUnit(formatted));
  if (formatted === "—" && value && typeof value === "object") return JSON.stringify(value);
  const displayField = field === "medicationInstruction" ? "medicationGuide" : field === "storageMethod" ? "storage" : field;
  return formatInstructionValue(displayField, formatted);
}

export function getOrderRerequestChanges(document: InstructionDocument, reviews: TaskInstructionReview[]) {
  const result = new Map<string, OrderRerequestChange | null>();
  const dispensing = document.queueType === "dispensing";

  for (const item of document.items) {
    if (item.attemptNo < 2) continue;
    const review = reviews.find(review => review.taskId === item.taskId);
    const entry = review?.current?.entries.find(entry => entry.kind === "clinical_edit" && entry.orderId === item.orderId);
    if (!entry || entry.deleted) continue;
    result.set(item.taskId, null);
    if (!entry.createdAt) continue;

    // The two records of a confirmed edit share the transaction timestamp.
    // Keep the original review when the latest re-request cannot be matched uniquely.
    const revisions = document.changes.filter(change => change.orderId === item.orderId && change.changeType === "re_request");
    const revision = revisions.at(-1);
    if (revision?.createdAt !== entry.createdAt ||
        revisions.filter(change => change.createdAt === entry.createdAt).length !== 1) continue;

    // The reason is optional: an edit saved without one shows no reason line.
    const { reason } = splitOrderChangeReason(entry.instruction);

    const before = displayFields(revision.before, {}, "", document.queueType);
    const after = displayFields(revision.after, {}, "", document.queueType);
    const beforeInputs = record(revision.before.detailInputs);
    const afterInputs = record(revision.after.detailInputs);
    const schemaVersion = revision.after.detailSchemaVersion ?? revision.before.detailSchemaVersion;
    const schema = getClinicalOrderFieldSchema(document.queueType, typeof schemaVersion === "number" ? schemaVersion : undefined);
    const keys = new Set([...Object.keys(beforeInputs), ...Object.keys(afterInputs)]);
    const fields: OrderRerequestChange["fields"] = [];

    const value = (raw: string) => raw === "—" ? "없음" : raw;
    const add = (key: string, label: string, before: string, after: string) => {
      if (before !== after) fields.push({ key, label, before: value(before), after: value(after) });
    };
    const quantity = (amount: string, unit: string) => formatOrderQuantity(amount, unit === "—" ? "" : unit);
    // In the order of the revision history: what was changed first, then the quantity that follows from it.
    add("dose", orderFieldLabels.dose, quantity(before.dose, before.doseUnit), quantity(after.dose, after.doseUnit));
    add("frequency", dispensing ? dispensingChangeLabels.frequency : orderFieldLabels.frequency, before.frequency, after.frequency);
    add("durationDays", orderFieldLabels.durationDays, before.days, after.days);
    if (dispensing) add("requestQuantity", orderFieldLabels.requestQuantity, quantity(before.total, before.totalUnit), quantity(after.total, after.totalUnit));
    else add("totalQuantity", orderFieldLabels.totalQuantity, quantity(before.total, before.totalUnit), quantity(after.total, after.totalUnit));
    for (const key of ["dose", "doseUnit", "frequency", "durationDays"]) keys.delete(key);
    if (before.total === text(beforeInputs.totalQuantity) && after.total === text(afterInputs.totalQuantity)) keys.delete("totalQuantity");
    if (before.totalUnit === text(formatPlanOrderTableUnit(text(beforeInputs.totalQuantityUnit))) &&
        after.totalUnit === text(formatPlanOrderTableUnit(text(afterInputs.totalQuantityUnit)))) keys.delete("totalQuantityUnit");

    for (const key of keys) {
      const label = dispensing && Object.hasOwn(dispensingChangeLabels, key)
        ? dispensingChangeLabels[key]
        : getOrderFieldLabel(key, schema?.fields.find(field => field.key === key)?.label ?? "기타 업무 항목");
      add(key, label, dispensingChangeValue(key, beforeInputs[key]), dispensingChangeValue(key, afterInputs[key]));
    }
    const mode = (plan: Record<string, unknown>) =>
      record(plan.calculationOutputs).actualDispenseSource === "manual_override" ? "수동 지정" : "자동 계산";
    if (dispensing) add("requestMode", "조제량 입력 방식", mode(revision.before), mode(revision.after));

    const orderInstruction = (plan: Record<string, unknown>) => text(plan.instruction);
    add("instruction", "오더별 지시", orderInstruction(revision.before), orderInstruction(revision.after));

    if (fields.length) result.set(item.taskId, { entry, orderName: item.name || document.name,
      productName: getProductName(item.sourceSnapshot, item.name), reason, fields });
  }
  return result;
}

export type InstructionHistoryChange = {
  key: string;
  label: string;
  before: string;
  after: string;
  /** Order item the change belongs to; empty for the set's common instruction. */
  itemName?: string;
  /** Licensed (English) product name of that item, when it differs. */
  productName?: string;
};

/**
 * "조제 메모: …" lines of the note column, by name, in order. A line without a
 * name continues the memo above it, or is the order's own instruction when first.
 */
export function splitInstructionNote(value: string | undefined) {
  const parts = new Map<string, string>();
  let label: string = orderFieldLabels.instruction;
  for (const line of (value ?? "").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed === "—") continue;
    const match = /^([^:]{1,30}):\s?(.*)$/.exec(trimmed);
    if (match) label = match[1];
    const text = match ? match[2] : trimmed;
    parts.set(label, parts.has(label) ? `${parts.get(label)}\n${text}` : text);
  }
  return parts;
}

/** Memos of a changed note, unchanged ones too, so a row can mark only the memos that changed. */
export function diffInstructionNote(before: string | undefined, after: string | undefined) {
  const previous = splitInstructionNote(before);
  const current = splitInstructionNote(after);
  const labels = [...new Set([...current.keys(), ...previous.keys()])];
  return labels.map(label => ({
    label,
    before: previous.get(label) ?? "",
    after: current.get(label) ?? "",
    changed: previous.get(label) !== current.get(label),
  }));
}

/**
 * Revision history rows with the shared field names and units joined to their
 * values ("요청 조제량 60 TAB → 90 TAB"), so the history reads like the
 * change notice and the instruction table.
 */
export function formatInstructionHistoryChanges(
  event: InstructionViewEvent,
  items: readonly InstructionViewItem[],
  queueType: "dispensing" | "treatment",
): InstructionHistoryChange[] {
  const rows: InstructionHistoryChange[] = [];
  const byItem = new Map<string, InstructionViewEvent["changes"]>();
  for (const change of event.changes) byItem.set(change.itemId, [...(byItem.get(change.itemId) ?? []), change]);
  const blank = (value: string) => (value && value !== "—" ? value : "");
  for (const [itemId, changes] of byItem) {
    const item = items.find(candidate => candidate.id === itemId);
    const names = { itemName: item?.name, productName: item?.productName };
    const find = (field: string) => changes.find(change => change.field === field);
    const paired = new Set<string>();
    const pair = (amountKey: "dose" | "total", unitKey: "doseUnit" | "totalUnit", label: string) => {
      const amount = find(amountKey);
      const unit = find(unitKey);
      if (!amount && !unit) return;
      paired.add(amountKey).add(unitKey);
      const currentAmount = item?.[amountKey] ?? "";
      const currentUnit = blank(item?.[unitKey] ?? "");
      const before = formatOrderQuantity(blank(amount ? amount.before : currentAmount), unit ? blank(unit.before) : currentUnit, "없음");
      const after = formatOrderQuantity(blank(amount ? amount.after : currentAmount), unit ? blank(unit.after) : currentUnit, "없음");
      if (before !== after) rows.push({ key: `${itemId}:${amountKey}`, label, before, after, ...names });
    };
    pair("dose", "doseUnit", orderFieldLabels.dose);
    pair("total", "totalUnit", queueType === "dispensing" ? orderFieldLabels.requestQuantity : orderFieldLabels.totalQuantity);
    for (const change of changes) {
      if (paired.has(change.field)) continue;
      // The note column holds several memos; only the ones that changed are listed, by their own names.
      if (change.field === "note") {
        for (const part of diffInstructionNote(change.before, change.after)) {
          if (!part.changed) continue;
          rows.push({ key: `${itemId}:note:${part.label}`, label: part.label, before: part.before || "없음", after: part.after || "없음", ...names });
        }
        continue;
      }
      const label = change.field === "instruction" ? "공통 지시"
        : change.field === "frequency" && queueType === "dispensing" ? dispensingChangeLabels.frequency
        : getOrderFieldLabel(change.field);
      const value = (raw: string) => blank(formatInstructionValue(change.field, raw)) || "없음";
      rows.push({ key: `${itemId}:${change.field}`, label, before: value(change.before), after: value(change.after), ...names });
    }
    // The request quantity follows from the dose, 빈도 and 일수, so it is listed after them.
    const quantity = rows.findIndex(row => row.key === `${itemId}:total`);
    const cause = rows.findLastIndex(row => [`${itemId}:frequency`, `${itemId}:days`].includes(row.key));
    if (quantity >= 0 && cause > quantity) rows.splice(cause, 0, ...rows.splice(quantity, 1));
  }
  return rows;
}
