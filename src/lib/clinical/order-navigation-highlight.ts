import type { CSSProperties } from "react";

/**
 * How long a row stays highlighted after a link or a "수정된 오더 보기" button
 * brings it into view. Shared by the chart's "오더 차트로 이동" and the work
 * screens, so every highlighted order looks and lasts the same.
 */
export const ORDER_NAVIGATION_HIGHLIGHT_MS = 2000;

/** Row style of a highlighted order on a shared EMR data table. */
export const orderNavigationHighlightStyle = {
  "--emr-table-row-state-surface": "var(--emr-status-info-bg)",
} as CSSProperties;
