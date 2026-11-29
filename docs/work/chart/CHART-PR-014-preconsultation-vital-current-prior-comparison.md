---
id: "CHART-PR-014"
status: "implemented"
area: "chart"
priority: "P1"
target_pr: "Browser comment / current and immediate-prior vital comparison"
source_docs:
  - "docs/agent-start-here.md"
  - "docs/engineering/current-status.md"
  - "docs/work/chart/CHART-PR-012-preconsultation-live-integration.md"
  - "docs/work/chart/CHART-PR-013-preconsultation-figma-alignment.md"
dependencies:
  - "CHART-PR-012"
  - "CHART-PR-013"
updated: "2026-11-29"
---

# Current And Immediate-Prior Visit Vital Comparison

## Goal

Make the preconsultation vital table match Figma `27742:18386` for the current-visit date cell and compare only the selected encounter's latest measurement with the immediately preceding encounter's latest measurement.

## Scope

- Render the current row as `오늘 (YY.MM.DD)` with the approved 56px, Neutral 200 border, Common 100 surface, and 15px date typography.
- Remove the old current-time and `현재` treatment from the date cell.
- Read at most one latest vital from the selected encounter and one latest vital from the immediately preceding non-cancelled encounter.
- Keep an absent current vital as an explicit empty state; do not relabel a historical value as today's value.
- Keep an absent prior-visit vital as a one-row comparison with no calculated deltas.
- Preserve the existing RPC signature, membership and `chart:view` enforcement, fixed search path, and authenticated-only execute grant.

## Out Of Scope

- Applying the migration to a remote Supabase project or deploying the application.
- New vital thresholds, clinical interpretation, schema fields, RLS changes, or broader history-table changes.
- Replacing the shared table primitive or changing unrelated header cells.

## Data Contract

1. `currentVital` is the latest `patient_vital_measurements` record whose `encounter_id` equals the selected encounter.
2. `previousEncounter` is the latest non-cancelled encounter for the same patient with `checked_in_at` before the selected encounter.
3. `previousVital` is that encounter's latest measurement only. A visit without a vital does not fall through to an older visit.
4. The UI identifies the current row by `encounterId`, not the array position returned by the RPC.

## Done When

- The browser test proves a second same-encounter measurement is not presented as the comparison row.
- The Figma date-cell surface, border, height, and colors are covered by browser assertions.
- The forward migration keeps the RPC security and access contract intact while encoding current/immediate-prior selection.
- Type, focused browser/server, lint, and docs checks pass locally.

## Verification

- `npx tsc --noEmit`: passed.
- Focused ESLint for the changed chart and browser/server-test files: passed with no errors or warnings.
- `npx playwright test tests/chart-preconsultation-context-server.spec.ts --reporter=line`: 5 passed.
- `npx playwright test tests/chart.spec.ts -g "chart consultation CTA moves from call to start before chart completion" --reporter=line`: 1 passed, including the current/prior-vital and Figma date-cell assertions.
- `npm run docs:check`: passed.
- The migration is intentionally local-only; no remote Supabase apply or application deployment was requested.

## 2026-07-21 Compact Delta Follow-Up

Figma CDS V2 node `27751:83046` is the approved visual contract for compact current-versus-prior deltas.

- Weight, temperature, and respiratory-rate deltas render only parentheses, one CDS direction icon, and the display-precision magnitude. Units and visible direction copy are omitted from the delta group.
- Blood pressure preserves systolic/diastolic order and renders one independently directed part per component, for example `(▲10/▼11)`. If exactly one component is unchanged, its stable position renders as `0`; if both are unchanged, the entire delta group is omitted.
- A missing prior encounter, a missing prior metric, an absent current metric, an incomplete blood-pressure pair, a non-finite value, or a difference that rounds to zero at display precision produces no delta group. The immediate prior encounter remains authoritative and an empty metric never falls through to an older visit.
- Direction color communicates increase/decrease only. Clinical threshold interpretation remains out of scope.
- The example arithmetic is `8.4 -> 6.8 = ▼1.6`; `▼2.4` is incorrect.
- Assistive copy stays concise, for example `체중 변화: 1.6 감소` and `혈압 변화: 수축기 10 증가, 이완기 11 증가`, while those words remain visually hidden.

### Follow-Up Verification

- `npx playwright test tests/vital-comparison-delta.spec.ts --reporter=line`: 5 passed.
- `npx playwright test tests/chart.spec.ts -g "chart consultation CTA moves from call to start before chart completion" --reporter=line`: 1 passed.
- Focused ESLint for the formatter, chart panel, and focused tests: passed with no output.
- `npx tsc --noEmit`: passed with no output.
- `npm run docs:check`: passed.

## 2026-11-29 Delta Badge Follow-Up

승욱 approved this change in the session on 2026-11-29. It supersedes the parentheses rendering in the 2026-07-21 compact delta contract. Reference mockup: `docs/design/flows/preconsultation-vital-delta-review.html`.

- Problem: in the wide table, `flex-wrap` with `space-between` placed the weight delta at the right edge of the same line and pushed narrower columns' deltas to a second line. One row had two delta positions.
- Each delta part renders as a shared `Badge` (`size="sm"`, `variant="secondary"`) with one CDS direction icon and the display-precision magnitude. Parentheses are removed. Increase uses `--emr-status-danger-bg` / `--emr-status-danger-text`; decrease uses `--emr-status-info-bg` / `--emr-status-info-text`. Badges have no border so they stay distinct from bordered judgment badges.
- Blood pressure renders one badge per component in systolic/diastolic order with a 2px gap. An unchanged component keeps the neutral secondary badge with `0`.
- The badge follows the value on the same line with a 4px gap. Wrapping is only a fallback for unusually long values.
- Column weights: date 13, weight 17, temperature 14, heart rate 16, respiratory rate 16, blood pressure 24 (was 15/20/13/13/13/26). The stacked layout now starts below a 940px table container (was 860px), because every column fits value plus badge on one line only from about 940px.
- Direction color still communicates increase/decrease only. Clinical threshold interpretation remains out of scope; the mockup's judgment-badge stage needs species reference ranges and clinical review first.
- Accessible copy is unchanged (`체중 변화: 0.06 증가`); badges stay `aria-hidden` inside the labelled `role="img"` group.

### Badge Follow-Up Verification

- `npx tsc --noEmit`: passed.
- Focused ESLint for the panel, its stories, and `tests/chart.spec.ts`: passed.
- `npx playwright test tests/vital-comparison-delta.spec.ts tests/chart.spec.ts -g "single vital|blood pressure|chart consultation CTA moves from call to start before chart completion"`: 6 passed. The chart test asserts badge text without parentheses, 20px height, and increase/decrease colors in the app route at the stacked width.
- `npx vitest run --project storybook src/features/chart/components/preconsultation-context-panel.stories.tsx`: 11 passed. `VitalsComparison` (958px table) asserts every badge is on the value line and inside its cell; `VitalsNarrowComparison` asserts badges sit below values.
- `tests/chart.spec.ts` tests `waiting chart saves and clears only today's vital values through the dialog` and `active chart context bar previews actual profiles (identity) and saves current encounter vitals` fail on both the baseline and this change at the vital dialog field lookup (`getByLabel("체중")`). They are pre-existing and unrelated to the comparison table.
- Not verified: the deployed site and hosted workspace data; the wide one-line layout in the real app shell at a panel width of 940px or more (verified in Storybook at the real 958px table width).
