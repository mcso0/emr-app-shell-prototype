"use client";

import { useLayoutEffect, useRef, useState } from "react";

/**
 * True while the toolbar's full-label layout does not fit its scroll container.
 * `contentKey` must change with anything that changes the full-label width, so a
 * compact toolbar is measured again with its labels before the next paint.
 */
export function useToolbarOverflow<T extends HTMLElement>(contentKey: string) {
  const toolbarRef = useRef<T>(null);
  const fullWidthRef = useRef(0);
  const [measuredKey, setMeasuredKey] = useState(contentKey);
  const [compact, setCompact] = useState(false);
  if (measuredKey !== contentKey) {
    setMeasuredKey(contentKey);
    setCompact(false);
  }

  useLayoutEffect(() => {
    const toolbar = toolbarRef.current;
    if (!toolbar) return;
    const measure = () => {
      // A collapsed panel has no layout; keep the last known state.
      if (!toolbar.clientWidth) return;
      if (compact) {
        if (toolbar.clientWidth >= fullWidthRef.current) setCompact(false);
      } else if (toolbar.scrollWidth > toolbar.clientWidth) {
        fullWidthRef.current = toolbar.scrollWidth;
        setCompact(true);
      }
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(toolbar);
    for (const child of toolbar.children) observer.observe(child);
    return () => observer.disconnect();
  }, [compact, contentKey]);

  return { toolbarRef, compact };
}
