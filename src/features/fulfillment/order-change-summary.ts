import { formatOrderFrequency, getOrderFieldLabel, orderFieldLabels } from "@/lib/clinical/order-display-format";
import type { EffectiveInstructions, OrderRerequestChange } from "./task-instruction-review-contract";

export type OrderChangeField = OrderRerequestChange["fields"][number];

const REASON_SEPARATOR = "\n사유: ";

/** A quantity change split for "3 → 5 TAB" when the unit stays; otherwise both full values and no unit. */
export function splitQuantityChange(before: string, after: string) {
  const parse = (value: string) => /^(.+?)\s+(\S+)$/.exec(value.trim());
  const from = parse(before);
  const to = parse(after);
  return from && to && from[2] === to[2] ? { before: from[1], after: to[1], unit: to[2] } : { before, after, unit: "" };
}

/** "3 → 5 TAB" or "3 TAB → 5 APPL". */
export function formatQuantityChange(before: string, after: string) {
  const value = splitQuantityChange(before, after);
  return `${value.before} → ${value.after}${value.unit ? ` ${value.unit}` : ""}`;
}

/** How much a quantity changed: "-0.75" or "+2". Empty when a value is not a plain number or the unit changed too. */
export function getQuantityDifference(before: string, after: string) {
  const value = splitQuantityChange(before, after);
  const plainNumber = /^-?\d+(?:\.(\d+))?$/;
  const from = plainNumber.exec(value.before);
  const to = plainNumber.exec(value.after);
  if (!from || !to) return "";
  // Round to the decimals that were entered, so 2.47 - 3.22 reads -0.75.
  const decimals = Math.max(from[1]?.length ?? 0, to[1]?.length ?? 0);
  const difference = Number((Number(value.after) - Number(value.before)).toFixed(decimals));
  return difference ? `${difference > 0 ? "+" : ""}${difference}` : "";
}

/** The difference with its unit: "-0.75 TAB". */
export function formatQuantityDifference(before: string, after: string) {
  const difference = getQuantityDifference(before, after);
  const { unit } = splitQuantityChange(before, after);
  return difference && unit ? `${difference} ${unit}` : difference;
}

const frequencyLabels = new Set(["빈도", "복용 주기", "횟수", "수행 주기"]);

/**
 * Splits the reason off a confirmed order edit note ("…\n사유: …").
 * A note without a reason, or with an ambiguous one, keeps the whole text as the body.
 */
export function splitOrderChangeReason(instruction: string) {
  const index = instruction.indexOf(REASON_SEPARATOR);
  if (index < 0 || index !== instruction.lastIndexOf(REASON_SEPARATOR)) return { body: instruction, reason: "" };
  return { body: instruction.slice(0, index), reason: instruction.slice(index + REASON_SEPARATOR.length).trim() };
}

/**
 * Reads the server's localized clinical edit note ("빈도: bid → tid\n사유: …") into
 * the same field list the dispensing screen builds from order revisions, so lab,
 * imaging and treatment show order changes in the same shape.
 */
export function parseClinicalEditEntry(entry: EffectiveInstructions["entries"][number]): { fields: OrderChangeField[]; reason: string; note: string } {
  const { body, reason } = splitOrderChangeReason(entry.instruction);
  const fields: OrderChangeField[] = [];
  const notes: string[] = [];
  body.split("\n").forEach((line, index) => {
    const match = /^([^:\n]{1,40}):\s(.*?)\s→\s(.*)$/.exec(line.trim());
    if (!match) {
      if (line.trim()) notes.push(line.trim());
      return;
    }
    const [, rawLabel, before, after] = match;
    const key = (Object.keys(orderFieldLabels) as (keyof typeof orderFieldLabels)[]).find(name => orderFieldLabels[name] === rawLabel);
    const label = frequencyLabels.has(rawLabel) ? orderFieldLabels.frequency : key ? getOrderFieldLabel(key) : rawLabel;
    const format = (value: string) => label === orderFieldLabels.frequency ? formatOrderFrequency(value) || value : value;
    fields.push({ key: `${index}:${rawLabel}`, label, before: format(before), after: format(after) });
  });
  return { fields, reason, note: notes.join("\n") };
}
