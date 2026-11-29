---
id: "DEMO-DATA-PR-004"
status: "done"
area: "demo-data"
priority: "P1"
target_pr: "#1147"
source_docs:
  - "docs/product/demo-data/cheongdam-demo-realism-plan-v1.md"
  - "docs/work/demo-data/DEMO-DATA-PR-003-cheongdam-chart-history-seed.md"
dependencies:
  - "DEMO-DATA-PR-003"
updated: "2026-11-29"
---

# Cheongdam Serum Reference Intervals And Abnormal Lab Values

## Goal

Make the lab results in the replayed Cheongdam charts look like an operating hospital: serum chemistry has plausible reference intervals, and the visits whose chart text mentions an abnormal finding carry that value.

## Background

DEMO-DATA-PR-003 left two gaps. The master serum result profiles (dog and cat) carry a deliberate placeholder interval of `10–20` for all 33 numeric analytes, so replayed chemistry values were 13–17 for every analyte (creatinine 15.3 mg/dL). And every replayed value sat inside its interval, while several charts describe raised BUN, creatinine or ALP.

## Approved Scope (승욱, 2026-11-29)

- Cheongdam workspace only. Master data is not changed.
- Override the serum chemistry intervals for the hospital through the app RPC `clair_save_lab_profile_intervals`.
- Purge the replayed visits and replay all 69 again with realistic values, including abnormal ones. 승욱 chose this over keeping the 66 existing chemistry values.
- Attach the 15 chart images again.

## Why A Full Replay

A saved result keeps the interval snapshot it was entered with. Rewriting a saved row and its entry snapshot directly, with the hash recomputed, makes the app reader `clair_get_lab_result_entry` fail with `lab_result_definition_snapshot_invalid`. The app correction flow would leave a visible correction on all 66 values. So the visits were replayed.

A replay gives every visit a new encounter id. Chart image storage paths contain the encounter id (`chart_soap_attachments_path` check), so the images had to be uploaded again with the service role key, which 승욱 supplied in a temporary local file.

## What Changed

- `supabase/snippets/demo-data-pr-004_serum_reference_intervals.sql`: 67 hospital overrides (34 dog items, 33 cat items), each with the full 33-interval set its profile requires. The intervals are fictional demo values in the style of common in-clinic analyzer ranges. They are not clinically validated.
- `scripts/demo-data/cheongdam-chart-history.data.mjs`: a `lab` field on five visits holds the abnormal values by analyte name. `build-cheongdam-chart-replay.mjs` passes it to the engine as `vals`; every other analyte gets a value inside its interval.
- `supabase/snippets/demo-data-pr-003_cheongdam_test_data_purge.sql`: audit events of the order catalog (hospital drug list, master cleanup) do not belong to a visit and are now kept.

Abnormal values, all judged `high`:

| Patient | Visit | Analyte | Value | Interval |
| --- | --- | --- | --- | --- |
| 토리 (dog) | 2026-06-24 | ALP | 298 | 23–212 |
| 토리 (dog) | 2026-11-25 | ALP | 236 | 23–212 |
| 복실 (dog) | 2026-08-12 | BUN | 29.4 | 7.0–27.0 |
| 복실 (dog) | 2026-08-12 | 총단백 | 8.5 | 5.2–8.2 |
| 복실 (dog) | 2026-08-12 | 백혈구 수 | 19.62 | 4.54–18.44 |
| 복실 (dog) | 2026-08-12 | 호중구 절대수 | 14.71 | 2.65–12.81 |
| 레오 (cat) | 2026-10-03 | BUN | 41.2 | 16.0–36.0 |
| 레오 (cat) | 2026-10-03 | 크레아티닌 | 2.8 | 0.8–2.4 |
| 레오 (cat) | 2026-10-31 | BUN | 39.5 | 16.0–36.0 |
| 레오 (cat) | 2026-10-31 | 크레아티닌 | 2.7 | 0.8–2.4 |

## Hosted Run (2026-11-29)

1. Rolled-back dry run: 67 overrides saved, active order sets not stale, one visit replayed with the new intervals and `vals` (BUN, 총단백, 백혈구 수, 호중구 절대수 judged `high`).
2. 승욱 ran the purge in the SQL Editor (dry run, then real). It also removed two receptions he had registered that afternoon (초코, 콩이; waiting, no chart), with his agreement. Readback: 0 encounters, 160 audit events (order catalog), 25 patients, 25 guardians.
3. Interval overrides applied: 67 bindings with an override, 0 order sets needing a refresh.
4. Replay engine reinstalled and 69 visits replayed, 4 per call, 18 calls, 0 failures.
5. 15 images uploaded to the new paths and attached with `demo-data-pr-003_chart_images_attach.sql`.

## Verification

- Hosted readback: 69 encounters, 67 completed, 67 signed charts, 67 paid invoices, 334 lab rows (320 `normal`, 10 `high`, 4 `not_judged`), 0 rows with the `10–20` interval, 15 ready attachments in 15 charts, no encounter, chart, invoice or lab row dated on the run day, no category-word visit purpose.
- `clair_get_lab_result_entry` as a veterinarian returned 레오's 2026-10-03 chemistry rows with value, interval and judgment.
- Production chart search listed 67 cards with visit purpose, primary and attending veterinarian, diagnoses and orders; image cards rendered for the visible rows.
- `npx playwright test tests/cheongdam-chart-replay-visit-purpose.spec.ts tests/cheongdam-chart-images.spec.ts tests/cheongdam-demo-history-removal.spec.ts`: 9 passed.
- Not checked on screen: the lab result detail screen, and the image cards below the first screen.

## Outcome (closed 2026-11-29)

PR #1147 was merged as `d9b38e92` and the Production deployment succeeded. Production chart search listed 67 cards with images after the release. 승욱 accepted the result and asked to close this item.

## Cleanup After Closing (2026-11-29)

- 승욱 ran `demo-data-pr-003_replay_engine_drop.sql` in the SQL Editor. Readback: 0 replay functions, 67 signed charts, 15 attachments.
- The 15 image objects at the old encounter paths were removed through the Storage API on 승욱's request. Readback: 21 Cheongdam objects in the bucket, 15 referenced by a chart, no attachment without its object. Production chart search still listed 67 cards and the loaded images returned `200 image/jpeg`.
- The temporary service role key file was deleted after the upload and again after this removal.

## Remaining

- Six older test objects (4 PNG, 2 WebM) remain in the `chart-soap-attachments` bucket under two encounters that the first purge removed. No chart refers to them. 승욱 did not ask for their removal; it needs the Storage API and his approval.
- Master unit labels that an override cannot change: SDMA and fructosamine are labeled mg/dL, and several hormone tests have no unit label.
- CBC differential percentages are independent values and do not sum to 100.
- Still open from DEMO-DATA-PR-003: hospitalization and surgery visits, reset behavior for replayed history.
