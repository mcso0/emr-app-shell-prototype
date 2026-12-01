#!/usr/bin/env node
// Measures what the browser really renders: computed styles and text geometry per element.
// Usage: node scripts/style-snapshot/capture.mjs --base http://127.0.0.1:3410 --out <dir> [--only id,id]
// The server must run in mock auth mode: NEXT_PUBLIC_AUTH_MODE=mock npx next dev -p 3410
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";

import { chromium } from "@playwright/test";

import { collect } from "./collect.mjs";
import { scenarios } from "./scenarios.mjs";

const { values } = parseArgs({
  options: {
    base: { type: "string", default: "http://127.0.0.1:3410" },
    out: { type: "string" },
    only: { type: "string" },
    screenshots: { type: "boolean", default: false },
  },
});

if (!values.out) throw new Error("--out <dir> is required.");

const { hostname, origin } = new URL(values.base);
if (!["127.0.0.1", "localhost"].includes(hostname)) {
  throw new Error("The capture clicks through the app, so it only runs against a local mock server.");
}

const only = values.only?.split(",");
const selected = scenarios.filter((scenario) => !only || only.includes(scenario.id));
const session = {
  id: "style-snapshot-session",
  role: "hospital_admin",
  roleLabel: "병원 관리자",
  storageMode: "local",
  issuedAt: "2026-05-02T00:00:00.000Z",
};

mkdirSync(values.out, { recursive: true });

const browser = await chromium.launch();
const failures = [];

async function settle(page) {
  await page.waitForLoadState("networkidle", { timeout: 15_000 }).catch(() => {});
  await page.evaluate(() => document.fonts.ready);
  // Wait until the DOM size has been stable for one second.
  let previous = -1;
  for (let quiet = 0, tries = 0; quiet < 4 && tries < 60; tries += 1) {
    const size = await page.evaluate(() => document.body.innerHTML.length);
    quiet = size === previous ? quiet + 1 : 0;
    previous = size;
    await page.waitForTimeout(250);
  }
}

for (const scenario of selected) {
  const context = await browser.newContext({
    viewport: { width: 1920, height: 1080 },
    locale: "ko-KR",
    timezoneId: "Asia/Seoul",
    colorScheme: "light",
    reducedMotion: "reduce",
    storageState: {
      cookies: [],
      origins: [
        {
          origin,
          localStorage: [{ name: "clair.mockAuth.session.v1", value: JSON.stringify(session) }],
        },
      ],
    },
  });
  const page = await context.newPage();
  await page.clock.setFixedTime(new Date("2026-05-01T10:30:00+09:00"));

  try {
    await page.goto(values.base + scenario.path, { timeout: 120_000 });
    await settle(page);
    for (const step of scenario.steps ?? []) {
      await step(page);
      await page.waitForTimeout(300);
    }
    // Keep the pointer away from the content so no hover style is measured.
    await page.mouse.move(0, 0);
    await settle(page);

    // Looping animations (skeletons) never settle, so measure them at their first frame.
    await page.evaluate(() => {
      for (const animation of document.getAnimations()) {
        if (animation.effect?.getComputedTiming().iterations === Infinity) {
          animation.pause();
          animation.currentTime = 0;
        }
      }
    });
    const entries = await page.evaluate(collect, { mode: "rest" });

    if (scenario.states) {
      // Read the end value of a state, not a frame of its transition.
      await page.addStyleTag({
        content: "*, *::before, *::after { transition: none !important; }",
      });
      const cdp = await context.newCDPSession(page);
      await cdp.send("DOM.enable");
      await cdp.send("CSS.enable");
      const { root } = await cdp.send("DOM.getDocument");
      const { nodeIds } = await cdp.send("DOM.querySelectorAll", {
        nodeId: root.nodeId,
        selector:
          scenario.states === "popup"
            ? "[data-style-snapshot-popup] [data-style-snapshot]"
            : "[data-style-snapshot]",
      });
      const probes = nodeIds.slice(0, 120);
      for (const [label, forcedPseudoClasses] of [
        ["hover", ["hover"]],
        ["focus", ["focus", "focus-visible"]],
      ]) {
        for (const nodeId of probes) {
          await cdp.send("CSS.forcePseudoState", { nodeId, forcedPseudoClasses });
        }
        Object.assign(
          entries,
          await page.evaluate(collect, { mode: label, popup: scenario.states === "popup" }),
        );
        for (const nodeId of probes) {
          await cdp.send("CSS.forcePseudoState", { nodeId, forcedPseudoClasses: [] });
        }
      }
    }

    writeFileSync(join(values.out, `${scenario.id}.json`), JSON.stringify(entries));
    if (values.screenshots) {
      await page.screenshot({ path: join(values.out, `${scenario.id}.png`), scale: "css" });
    }
    console.log(`captured ${scenario.id}: ${Object.keys(entries).length} entries`);
  } catch (error) {
    failures.push(scenario.id);
    console.error(`FAILED ${scenario.id}: ${String(error.message).split("\n")[0]}`);
  } finally {
    await context.close();
  }
}

await browser.close();

if (failures.length > 0) {
  console.error(`${failures.length} scenario(s) failed: ${failures.join(", ")}`);
  process.exit(1);
}
