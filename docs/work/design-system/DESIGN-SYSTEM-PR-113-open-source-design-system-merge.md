---
id: DESIGN-SYSTEM-PR-113
status: in_progress
area: design-system
priority: P1
target_pr: several small PRs to main; 승욱 gave conditional approval for this task on 2026-12-01
created: 2026-12-02
source_docs:
  - docs/design/system/DESIGN.md
  - docs/engineering/operations/release-environment-policy.md
dependencies: []
---

# Merge Onto The Open Source Design System

## Goal

CLAiR EMR becomes a real consumer of 승욱's open source clinical design system
(working title "진료 업무 UI"). It uses that system's tokens and the components
that both systems have. The open source repository is local and has no remote.

## Authorization

승욱, 2026-12-01: "합치기 작업을 끝까지 진행해. 조건을 통과한 PR은 main에 병합해도 돼."

This is a conditional scope approval (see Approval Reuse in the release policy).
It covers this task only. Every PR must meet all of these conditions:

1. The automatic `Release Check` passes.
2. A before/after comparison of computed styles on the affected screens shows
   no difference, or only differences that move CLAiR to the open source look.
   The PR body lists those differences.
3. The PR does not touch the database, RLS, permissions, billing or payment
   logic, or real data.
4. The curated demo charts (마루, 망고) are not edited.

Every merge also follows the release policy: Ready Preview for the exact head,
recorded SHAs, scoped smoke and a rollback candidate. Automatic Preview is
held, so each PR gets a one-off Preview.

Stop and report when verification cannot be fixed inside the scope, when the
work needs a database, security or permission change, or when it needs new
cost, external publication or real data.

## Stages

| Stage | Content | State |
| --- | --- | --- |
| 1 | Read-only comparison: 58 token pairs (29 equal) and 39 rows of overlapping components | done |
| 2 | Safety net: computed-style capture and a browser smoke group | this PR |
| 3 | Dependencies and tokens; size checked again | next |
| 4 | Components in batches, one PR per batch | |
| 5 | Classify the components that only CLAiR has | |
| 6 | Figma file and design system artifact (a different session owns this work) | |
| 7 | Release preparation for the open source system | |

## Stage 2: Safety Net

### Computed-style capture

`scripts/style-snapshot/` opens 30 screens and states in mock auth mode. It
records what the browser renders: font, colour, spacing, border, shadow, size
and position. For up to 120 controls per scenario it also records the forced
hover and focus styles. Scenarios without interaction states are left out.
Keys use visible text and accessible names, not DOM paths, so a snapshot stays
comparable after a component is replaced.

```bash
NEXT_PUBLIC_AUTH_MODE=mock npx next dev -H 127.0.0.1 -p 3410
npm run styles:capture -- --base http://127.0.0.1:3410 --out <folder>
npm run styles:diff -- <before folder> <after folder> [--geometry]
```

Rules for a comparison:

- Capture the base commit and the candidate on the same computer. Text
  geometry depends on the font engine of the operating system.
- Restart the server before each capture. Mock stores keep changes until the
  server stops.
- Put the grouped `styles:diff` output in the PR body.
- The tool only runs against `localhost` or `127.0.0.1`.

The baseline is not committed. It is about 15 MB, it would change with every
batch, and it is valid only on one operating system. Each PR captures its exact
base commit instead.

Limits: no canvas, pseudo-element or image content, and no dark mode. A state
that has no scenario is not measured. Open each new state in a new scenario.

### Browser smoke

`npm run test:smoke` runs 14 tests from `tests/smoke`. They check nine main
screens, the login form, a menu, a dialog, a select and the reception form.
They also check keyboard use, focus return and uncaught page errors. The tests
only open and close surfaces, so they do not change the mock stores.
`.github/workflows/smoke.yml` runs them on each PR. The job is not a required
check, and branch protection is unchanged.

## Out Of Scope

Database, RLS, permission, billing and payment changes; the status model, save
recovery and work-entry authority rules; real data; publication of the open
source system; the Figma file.

## Verification

Evidence for each PR is in its body. Stage 2 evidence:

- Two captures of unchanged code: 30 scenarios, 29,334 entries, no difference.
- Detection check: one letter-spacing token was changed temporarily. The diff
  reported the 14px controls and texts that use it (0.196px to 0.28px). The
  change was reverted.
- Browser smoke: 14 of 14 passed in three consecutive local runs.
