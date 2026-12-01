"use client";

import { useEffect, useRef, type ReactNode } from "react";

import { cn } from "@/lib/utils";

import styles from "./site.module.css";

/**
 * Press ripple for the site's pill controls. One listener serves every element marked
 * with `data-ds-ripple`, including the ones rendered in popups outside the page root.
 */
export function SiteInteractions() {
  useEffect(() => {
    function start(event: PointerEvent) {
      if (!(event.target instanceof Element)) return;

      const pill = event.target.closest<HTMLElement>("[data-ds-ripple]");
      if (!pill || pill.matches(":disabled, [aria-disabled='true']")) return;

      const rect = pill.getBoundingClientRect();
      pill.style.setProperty("--ds-ripple-x", `${event.clientX - rect.left}px`);
      pill.style.setProperty("--ds-ripple-y", `${event.clientY - rect.top}px`);
      pill.removeAttribute("data-ripple");
      // Reading layout restarts the animation when the same pill is pressed again.
      void pill.offsetWidth;
      pill.setAttribute("data-ripple", "true");
    }

    function end(event: AnimationEvent) {
      if (event.target instanceof HTMLElement && event.target.dataset.ripple) {
        event.target.removeAttribute("data-ripple");
      }
    }

    document.addEventListener("pointerdown", start);
    document.addEventListener("animationend", end);

    return () => {
      document.removeEventListener("pointerdown", start);
      document.removeEventListener("animationend", end);
    };
  }, []);

  return null;
}

/**
 * Plays the entrance of its content when it scrolls into view. Content that is already on
 * screen at load, and every visitor who prefers reduced motion, sees it without waiting.
 */
export function Reveal({ className, children }: { className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = ref.current;
    if (!element || !("IntersectionObserver" in window)) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (element.getBoundingClientRect().top < window.innerHeight) return;

    element.dataset.reveal = "pending";

    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;

        element.dataset.reveal = "in";
        observer.disconnect();
      },
      { rootMargin: "0px 0px -12% 0px" }
    );

    observer.observe(element);

    return () => observer.disconnect();
  }, []);

  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}

/**
 * Keeps the hero collage at its designed 1040px width and scales it down as one piece on
 * narrower screens, the way an image would shrink.
 */
export function ShowcaseStage({ children }: { children: ReactNode }) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const viewport = viewportRef.current;
    const stage = stageRef.current;
    if (!viewport || !stage) return;

    function fit() {
      if (!viewport || !stage) return;

      const scale = Math.min(1, viewport.clientWidth / stage.offsetWidth);
      stage.style.setProperty("--ds-showcase-scale", String(scale));
      viewport.style.height = scale < 1 ? `${stage.offsetHeight * scale}px` : "";
      viewport.dataset.ready = "true";
    }

    fit();

    const observer = new ResizeObserver(fit);
    observer.observe(viewport);
    observer.observe(stage);

    return () => observer.disconnect();
  }, []);

  return (
    <div className={styles.showcase}>
      <div ref={viewportRef} className={styles.showcaseViewport}>
        <div ref={stageRef} className={styles.showcaseStage}>
          {children}
        </div>
      </div>
    </div>
  );
}

/**
 * Lays its content out at a fixed design width and scales it as one piece to the stage
 * around it, the way an image would. Small controls grow up to `maxScale`; wide examples
 * shrink until all of them is in view. Only this wrapper is scaled, never a component's own styles.
 * `contain` fits the height of a fixed-height stage as well as its width.
 */
export function FitStage({
  width,
  maxScale = 1,
  contain = false,
  children,
}: {
  width: number;
  maxScale?: number;
  contain?: boolean;
  children: ReactNode;
}) {
  const outerRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const outer = outerRef.current;
    const inner = innerRef.current;
    if (!outer || !inner) return;

    function fit() {
      if (!outer || !inner) return;

      const available = outer.clientWidth;
      // A stage inside a closed tab has no size. Keep the last fit until it is shown again.
      if (!available) return;

      let scale = available / width;
      if (contain && inner.offsetHeight) scale = Math.min(scale, outer.clientHeight / inner.offsetHeight);
      scale = Math.min(maxScale, scale);

      inner.style.transform = scale === 1 ? "" : `scale(${scale})`;
      outer.style.height = contain ? "" : `${inner.offsetHeight * scale}px`;
    }

    fit();

    const observer = new ResizeObserver(fit);
    observer.observe(outer);
    observer.observe(inner);

    return () => observer.disconnect();
  }, [width, maxScale, contain]);

  return (
    <div
      ref={outerRef}
      className={cn("flex w-full min-w-0 justify-center", contain ? "items-center self-stretch" : "items-start")}
    >
      <div
        ref={innerRef}
        className="flex-none"
        style={{ width, transformOrigin: contain ? "center" : "center top" }}
      >
        {children}
      </div>
    </div>
  );
}

/** Full-width wordmark that sinks below the page edge. The crop is fitted to the rendered text. */
export function FooterWordmark({ text, className }: { text: string; className?: string }) {
  const ref = useRef<SVGSVGElement>(null);

  useEffect(() => {
    const svg = ref.current;
    const label = svg?.querySelector("text");
    if (!svg || !label) return;

    function fit() {
      if (!svg || !label) return;

      const box = label.getBBox();
      if (box.width > 0) svg.setAttribute("viewBox", `${box.x} -110 ${box.width} 100`);
    }

    fit();
    void document.fonts?.ready.then(fit);
  }, []);

  return (
    <svg
      ref={ref}
      aria-hidden="true"
      focusable="false"
      viewBox="0 -110 1400 100"
      className={cn(styles.footerWordmark, className)}
    >
      <text x="0" y="0" fontSize="140" fontWeight="600">
        {text}
      </text>
    </svg>
  );
}
