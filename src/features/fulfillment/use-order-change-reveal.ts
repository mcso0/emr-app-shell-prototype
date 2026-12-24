"use client";

import { useCallback, useEffect, useState, type RefObject } from "react";
import { ORDER_NAVIGATION_HIGHLIGHT_MS } from "@/lib/clinical/order-navigation-highlight";

/** One press of "수정된 오더 보기": the targets to open, with a token so a second press repeats it. */
export type OrderChangeRevealRequest = { ids: readonly string[]; token: number };

const none: ReadonlySet<string> = new Set();

/** Marks the rows a reveal highlights; the first one in the document is scrolled into view. */
export const ORDER_CHANGE_HIGHLIGHT_ATTRIBUTE = "data-order-change-highlight";

/**
 * Behind the order change alert's "수정된 오더 보기" button. A screen passes the
 * request down so collapsed groups, filters and row notes can open; rows whose id
 * is in `highlighted` carry {@link ORDER_CHANGE_HIGHLIGHT_ATTRIBUTE} and the
 * shared highlight style, like the chart's "오더 차트로 이동".
 */
export function useOrderChangeReveal(rootRef?: RefObject<HTMLElement | null>) {
  const [request, setRequest] = useState<OrderChangeRevealRequest | null>(null);
  const [highlighted, setHighlighted] = useState<ReadonlySet<string>>(none);
  const reveal = useCallback((ids: readonly string[]) => {
    if (!ids.length) return;
    setRequest(previous => ({ ids, token: (previous?.token ?? 0) + 1 }));
    setHighlighted(new Set(ids));
  }, []);

  useEffect(() => {
    if (!request) return;
    // Groups and notes open while the request renders; scroll once the layout has settled.
    const frame = requestAnimationFrame(() => {
      const root = rootRef?.current ?? document;
      root.querySelector<HTMLElement>(`[${ORDER_CHANGE_HIGHLIGHT_ATTRIBUTE}]`)
        ?.scrollIntoView({ block: "center", inline: "nearest" });
    });
    const timer = window.setTimeout(() => setHighlighted(none), ORDER_NAVIGATION_HIGHLIGHT_MS);
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(timer);
    };
  }, [request, rootRef]);

  return { request, highlighted, reveal };
}

/**
 * Calls `onReveal` once for each new request that names one of `ids`, during
 * render, so a group opens in the same commit as the highlight it reveals.
 */
export function useOrderChangeRevealResponse(request: OrderChangeRevealRequest | null | undefined, ids: readonly string[], onReveal: (targets: readonly string[]) => void) {
  const [handled, setHandled] = useState(request?.token ?? 0);
  if (request && request.token !== handled) {
    setHandled(request.token);
    const targets = request.ids.filter(id => ids.includes(id));
    if (targets.length) onReveal(targets);
  }
}
