/**
 * Motion values for framer-motion, in seconds. They mirror the `--clair-motion-*` tokens in
 * `src/styles/tokens/clair.css`. CSS reads the tokens; JS-driven motion reads this file.
 * The rules behind the values are in `docs/design/system/DESIGN.md` under "Motion".
 */
export const MOTION_DURATION = {
  fast: 0.12,
  panelEnter: 0.16,
  panelExit: 0.12,
  drawerEnter: 0.18,
  drawerExit: 0.14,
  normal: 0.18,
} as const;

/** `--clair-motion-easing-standard`. Used for enter and exit alike: exits get shorter, not a slow start. */
export const MOTION_EASE_STANDARD = [0.2, 0, 0, 1] as const;

const INSTANT = { duration: 0 } as const;

/**
 * Transitions for content that folds open and shut. `enter` and `exit` drive the folding body,
 * `chrome` drives what moves with it, such as the chevron.
 * With reduced motion the fold is immediate, because a height change is movement.
 */
export function getCollapseTransitions(reduceMotion: boolean | null) {
  if (reduceMotion) return { enter: INSTANT, exit: INSTANT, chrome: INSTANT };

  const enter = { duration: MOTION_DURATION.panelEnter, ease: MOTION_EASE_STANDARD };
  const exit = { duration: MOTION_DURATION.panelExit, ease: MOTION_EASE_STANDARD };

  return {
    enter: { height: enter, opacity: { duration: MOTION_DURATION.fast, ease: MOTION_EASE_STANDARD }, y: enter },
    exit: { height: exit, opacity: exit, y: exit },
    chrome: enter,
  };
}
