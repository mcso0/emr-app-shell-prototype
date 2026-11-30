"use client";

import { useState, useSyncExternalStore } from "react";

import { EmrStatusBadge } from "@/components/emr/status-badge";
import type { EmrTableDensity } from "@/components/emr/table-density";
import { EmrTableDensitySelector } from "@/components/emr/table-density-selector";
import {
  EmrTableCellText,
  EmrTableHeaderCell,
} from "@/components/emr/table-primitives";
import {
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

// Token readouts never change after load, so the store has nothing to subscribe to.
const subscribe = () => () => {};
const emptySnapshot = () => "";

function readToken(name: string) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

function toRgb(color: string) {
  const canvas = document.createElement("canvas");
  canvas.width = 1;
  canvas.height = 1;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context || !color) return null;

  context.fillStyle = color;
  context.fillRect(0, 0, 1, 1);
  const [red, green, blue] = context.getImageData(0, 0, 1, 1).data;

  return [red, green, blue] as const;
}

function toHex(color: string) {
  const rgb = toRgb(color);
  if (!rgb) return "";

  return `#${rgb.map((channel) => channel.toString(16).padStart(2, "0")).join("").toUpperCase()}`;
}

function getLuminance(rgb: readonly [number, number, number]) {
  const [red, green, blue] = rgb.map((channel) => {
    const value = channel / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });

  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

function getContrast(foreground: string, background: string) {
  const foregroundRgb = toRgb(foreground);
  const backgroundRgb = toRgb(background);
  if (!foregroundRgb || !backgroundRgb) return "";

  const lighter = Math.max(getLuminance(foregroundRgb), getLuminance(backgroundRgb));
  const darker = Math.min(getLuminance(foregroundRgb), getLuminance(backgroundRgb));

  return `${((lighter + 0.05) / (darker + 0.05)).toFixed(1)}:1`;
}

const readoutClassName = "emr-text-metadata font-mono text-[var(--emr-text-secondary)]";

/** Shows the value a length or raw token resolves to in this browser. */
export function TokenValue({ name }: { name: string }) {
  const value = useSyncExternalStore(subscribe, () => readToken(name), emptySnapshot);

  return <span className={readoutClassName}>{value}</span>;
}

/** Shows the sRGB hex value a color token resolves to in this browser. */
export function TokenColorValue({
  name,
  tone = "default",
}: {
  name: string;
  /** Use `inverse` when the readout sits on a dark or saturated tile. */
  tone?: "default" | "inverse";
}) {
  const value = useSyncExternalStore(subscribe, () => toHex(readToken(name)), emptySnapshot);

  return (
    <span className={tone === "inverse" ? "emr-text-metadata font-mono text-current" : readoutClassName}>
      {value}
    </span>
  );
}

/** Shows the measured contrast ratio between two color tokens. */
export function TokenContrast({
  foreground,
  background,
}: {
  foreground: string;
  background: string;
}) {
  const value = useSyncExternalStore(
    subscribe,
    () => getContrast(readToken(foreground), readToken(background)),
    emptySnapshot
  );

  return <span className={readoutClassName}>{value}</span>;
}

// Synthetic demo records. None of these describe a real patient or guardian.
const densityRows = [
  { id: "density-1", patient: "콩이", order: "경구약 3종 · 5일분", status: "조제중" },
  { id: "density-2", patient: "코코", order: "피부 연고", status: "재요청" },
  { id: "density-3", patient: "하루", order: "처방 사료 소포장", status: "완료" },
];

/** `minWidth` is the table's minimum width. Pass 0 where the preview has to fit a narrow card. */
export function DensityPreview({ minWidth = 480 }: { minWidth?: number } = {}) {
  const [density, setDensity] = useState<EmrTableDensity>("standard");

  return (
    <div className="flex flex-col gap-3">
      <EmrTableDensitySelector className="self-start" value={density} onValueChange={setDensity} />
      <div className="overflow-hidden rounded-[var(--emr-radius-panel)] border border-[var(--emr-border-default)] bg-[var(--emr-surface-panel)]">
        <Table density={density} layout="fill" minWidth={minWidth}>
          <TableHeader>
            <TableRow>
              <EmrTableHeaderCell>환자</EmrTableHeaderCell>
              <EmrTableHeaderCell>지시</EmrTableHeaderCell>
              <EmrTableHeaderCell>상태</EmrTableHeaderCell>
            </TableRow>
          </TableHeader>
          <TableBody>
            {densityRows.map((row) => (
              <TableRow key={row.id}>
                <TableCell>
                  <EmrTableCellText>{row.patient}</EmrTableCellText>
                </TableCell>
                <TableCell>
                  <EmrTableCellText>{row.order}</EmrTableCellText>
                </TableCell>
                <TableCell>
                  <EmrStatusBadge label={row.status} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
