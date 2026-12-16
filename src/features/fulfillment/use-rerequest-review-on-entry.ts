"use client";

import { useEffect, useEffectEvent, useRef } from "react";
import type { TaskInstructionReview } from "./task-instruction-review-contract";

const SEEN_KEY = "clair.order-change-review.seen.v1";

function readSeen(): string[] {
  try {
    const value = JSON.parse(window.localStorage.getItem(SEEN_KEY) ?? "[]");
    return Array.isArray(value) ? value.filter(item => typeof item === "string") : [];
  } catch { return []; }
}

/**
 * Identifies the unacknowledged order changes of a document by their version
 * keys, so the change dialog opens once per change. Empty when there is none.
 */
export function orderChangeReviewKey(reviews: readonly TaskInstructionReview[]) {
  return [...new Set(reviews
    .filter(review => review.requiresAcknowledgement && review.current?.entries.some(entry => entry.kind === "clinical_edit" && !entry.deleted))
    .map(review => review.current!.versionKey))].sort().join(":");
}

/**
 * Opens the order change dialog the first time a person enters a re-requested
 * document for a given change. Entering again for the same change does not
 * reopen it (remembered in this browser); a newer edit opens it once more.
 */
export function useRerequestReviewOnEntry(key: string, open: () => void) {
  const opened = useRef("");
  const openLatest = useEffectEvent(open);
  useEffect(() => {
    if (!key || opened.current === key) return;
    opened.current = key;
    const seen = readSeen();
    if (seen.includes(key)) return;
    try {
      window.localStorage.setItem(SEEN_KEY, JSON.stringify([...seen, key].slice(-100)));
    } catch { /* Without storage the dialog still opens once per page visit. */ }
    openLatest();
  }, [key]);
}
