---
id: "CLINICAL-MASTER-PR-015"
type: "Work Item"
title: "Diagnosis publisher, workspace catalog adoption, and chart classification search"
description: "Publishes the reviewed synthetic diagnosis hierarchy, adopts it into three demo workspaces, and connects the Assessment classification dialog to durable chart diagnosis snapshots."
status: "in_progress"
area: "clinical-master"
priority: "P0"
tags: ["diagnosis", "clinical-master", "chart", "supabase", "production-demo"]
target_pr: "Diagnosis runtime adoption and Assessment classification search"
source_docs:
  - "docs/engineering/data-model/clair-clinical-master-data-target-architecture.md"
  - "docs/engineering/data-model/clair-clinical-master-airtable-authoring-export-contract.md"
  - "docs/work/clinical-master/CLINICAL-MASTER-PR-007-diagnosis-foundation.md"
  - "docs/work/clinical-master/CLINICAL-MASTER-PR-013-airtable-operational-master-v3.md"
dependencies:
  - "CLINICAL-MASTER-PR-007"
  - "CLINICAL-MASTER-PR-013"
  - "CLINICAL-MASTER-PR-014"
updated: "2026-08-25"
---

# Clinical Master PR-015: Diagnosis runtime adoption

## Goal

Publish the existing synthetic diagnosis hierarchy, adopt twelve diagnoses into
the three approved demo workspaces, and replace the chart's mock classification
search with a permission-checked workspace catalog that stores immutable
diagnosis classification snapshots.

## Scope

- Extend the private clinical-master publisher for `diagnosis_category`,
  `diagnosis`, and `diagnosisCategoryLinks` in one idempotent release.
- Extend `public.diagnosis_catalog` as the workspace-owned diagnosis catalog and
  adopt the published twelve-diagnosis fixture into the pilot, Cheongdam, and
  `clair-demo` workspaces only.
- Add a workspace/permission-checked diagnosis catalog search RPC and route.
- Store catalog revision and the effective diagnosis/system/disease-group
  snapshot when a chart diagnosis is saved.
- Port the approved responsive `분류 검색` dialog and connect completion to the
  existing chart diagnosis persistence boundary.
- Keep the fourteen existing synthetic/free-text encounter diagnoses unchanged.
- Update affected source docs, work status, and a Korean completion report from
  verified results.

## Out Of Scope

- Clinical terminology import or a claim that synthetic diagnoses are reviewed
  clinical standards.
- Real hospital, patient, guardian, staff, billing, or identity data.
- Adoption into `clair-foreign-demo` or any workspace outside the exact three
  demo allowlist.
- Automatic diagnosis correctness, treatment/order recommendations, or billing
  behavior changes.
- Deleting or backfilling the existing fourteen encounter diagnosis rows.
- New shared dialog/design-system APIs.

## Done When

- The publisher accepts the exact six systems, six disease groups, twelve
  diagnoses, and twelve primary links and rejects invalid hierarchy/link states.
- Each allowlisted workspace has twelve active master-derived diagnosis catalog
  rows; `clair-foreign-demo` stays unchanged and empty.
- Catalog reads require active membership plus `chart:view`; direct browser
  access to the private master remains denied.
- Catalog-linked chart saves resolve the active workspace row server-side and
  persist its revision and immutable classification snapshot; free text remains
  supported.
- The approved dialog supports combined classification search, selection,
  reordering, diagnosis-type adjustment, active existing-selection
  reconciliation, completion, responsive layouts, and loading/empty/error/
  permission states.
- Focused tests, security checks, typecheck, build, docs checks, rollback-only
  database replay, remote synthetic readback, and scoped authenticated smoke are
  recorded. Production merge/deploy still follows the exact-candidate release
  approval gate.

## Verification

- `npx playwright test tests/clinical-master-diagnosis-runtime.spec.ts --project=chromium --reporter=line`
- `npx playwright test tests/chart-diagnosis-catalog.spec.ts --project=chromium --reporter=line`
- `npx playwright test tests/chart.spec.ts --project=chromium --reporter=line`
- `npm run security:secrets`
- `npm run docs:check`
- `npm run lint`
- `npx tsc --noEmit`
- `npm run build`
- `git diff --check`

## Implementation And Verification Status

Local release-candidate implementation is complete. The candidate includes the
diagnosis-only publisher, workspace adoption/catalog projection, permission-
checked search RPC and route, chart catalog snapshot persistence, and the
approved responsive classification dialog. The existing free-text diagnosis
path remains supported.

Verified against a fresh local Supabase reset on 2026-08-25:

- exact publish: 6 systems, 6 disease groups, 12 diagnoses, and 12 primary links
- canonical payload fingerprint:
  `c6309d0ed739acc0ea4bd095b621c3c5db4cb6509542d78bd886d67c0ea304a0`
- identical release retry returned the existing release without changing the
  protected publication state
- invalid system parent, system-direct diagnosis link, missing primary, and
  duplicate primary inputs were rejected
- a changed candidate release was replayed inside a rollback-only transaction
  with no residual release, master, review, version, or catalog rows
- pilot, Cheongdam, and `clair-demo` each adopted exactly 12 active catalog rows
  and 12 primary classification rows; `clair-foreign-demo` remained at zero
- exact adoption retry preserved the catalog fingerprint
- a changed second release created release-owned revisions for all 24 records;
  all 12 diagnosis link revisions and all 6 disease-group parent revisions
  matched the dependency revisions captured by that release
- inactive unmodified catalog rows were reactivated by re-adoption, while a
  customized row preserved its local display value, recorded `merge_state =
  review_required`, and saved the actually reflected `last_applied_revision`
  rather than the newer observed source revision
- a concurrent adopter/chart-save probe completed after row-lock wait without
  timeout or deadlock; both paths lock catalog IDs in deterministic order
- allowed active `chart:view` members searched each target workspace; missing
  permission, cross-workspace, inactive membership, authenticated direct
  catalog/master reads, and anonymous direct catalog/master reads were denied
- a rollback-only chart save proved one catalog diagnosis plus one free-text
  diagnosis, server-side catalog resolution, immutable snapshot/revision
  preservation on retry, null catalog metadata for free text, and unique audit
  event IDs
- a free-text-only A→B edit produced distinct privacy-safe SHA-256 values in
  the before/after audit projection without storing unrestricted text in the
  audit event
- the focused dialog browser test covers filtering, active existing-selection
  state, deselection/reselection and empty reconciliation, diagnosis type,
  preserved existing primary metadata, drag/keyboard reorder, the always-visible
  remove action, Figma geometry, completion readback, and all four responsive
  widths
- independent security-boundary review finished with `MUST-FIX: 0`; remaining
  advice is limited to richer actor/reason metadata for future reusable
  privileged-adoption audit contracts and more specific route error rendering
  for a permission race

Remote state is still pending. No migration, diagnosis release, workspace
adoption, pull request merge, Vercel deployment, or authenticated production
smoke is claimed here. Before any shared-project write, refresh the exact remote
before-state and use the release order: additive migration, synthetic publish,
three-workspace adoption, application deployment.

## Handoff Notes

- Source data is the existing synthetic authoring fixture: six systems, six
  disease groups, twelve diagnoses, and twelve links.
- Default newly selected diagnosis type is `suspected`; the veterinarian may
  change it before completion.
- Existing encounter rows remain free-text history even when names match the new
  catalog.
- The primary UI classification uses the primary disease-group link. The master
  link model remains multi-classification capable.

## 2026-08-25 Figma V2 Follow-up Candidate

The report-reviewed classification dialog follow-up was implemented in the
isolated `codex/diagnosis-classification-v2-20260825` worktree and promoted
through the approved release flow. This slice does not publish a new master
release or adopt another workspace; its exact multi-primary migration and app
deployment are recorded below.

- The dialog now uses the final 1120 × 680 four-column desktop contract, 56px
  header, 64px footer, 16px section insets, 34px classification rows, and the
  report-approved diagnosis and selected-item row components.
- Diagnosis search keeps the icon at the right of the resting header. The open
  search state replaces the title/count with a minimum 148px field, omits a
  search-result count, debounces remote input by 150ms, and keeps prior results
  visible while the next request is pending.
- Initial catalog pages are cached and in-flight requests are deduplicated by
  actor plus workspace. Permission loss clears the scoped cache. Catalogs with
  a null cursor filter locally; larger catalogs use the existing permission-
  checked route and cursor RPC in 50-row pages.
- Selected rows support drag and keyboard reorder, independent diagnosis type,
  multiple ghost-style `주진단` toggles, and a hover/focus-only outlined trash
  action over a white gradient that masks the type dropdown.
- Migration
  `20260825135815_chart_multi_primary_diagnoses.sql` removes the encounter-level
  unique-primary index and the latest save-RPC single-primary rejection while
  retaining ordered lookup, workspace/permission checks, snapshots, and audit
  output. The approved exact SQL was applied remotely as
  `20260825135815_chart_multi_primary_diagnoses`; readback confirmed the unique
  index is gone, the ordered partial index is non-unique, the single-primary
  guard is absent, and the locked search path plus authenticated-only execute
  boundary remain intact. Existing 14 diagnosis rows were preserved and no
  encounter had multiple primary rows before rollout.
- Focused coverage now proves the final search/header geometry, minimum search
  width, multi-primary selection, hover gradient/delete behavior, responsive
  dimensions, debounced server search, cursor append, scoped request cache, and
  multi-primary server persistence.
- Final local verification passed TypeScript, lint, production build,
  documentation validation, tracked-secret scanning, diff checks, 14 focused
  tests, and all 53 existing chart behavior tests. The remaining chart reference
  screenshot mismatch reproduces unchanged on `origin/main` (4,827 pixels,
  approximately 1%) and is not introduced by this candidate.

## 2026-08-26 Figma Correction Candidate

This follow-up corrects the already released classification dialog against the
linked Figma V2 nodes. It changes only the client dialog and its encounter-draft
reconciliation; it does not change clinical master data, Supabase schema, remote
workspace adoption, permissions, or persistence APIs.

- Diagnosis rows now use the same 34px density and typography as the diagnosis
  system and disease-group rows. Section titles use the Figma semibold weight,
  and `전체 삭제` uses the 24px outline button treatment.
- The diagnosis-list scrollbar is anchored 4px inside the diagnosis section's
  right edge instead of consuming space beside the selected-items column.
- Selected rows remove the dialog-level `주진단` control. Their remove action is
  an always-visible 24px ghost X button, while drag reorder and diagnosis-type
  selection remain available. Existing primary metadata is preserved when a
  retained diagnosis is saved; primary editing stays in the owning Assessment
  diagnosis table.
- Catalog-backed encounter diagnoses hydrate as selected but enabled rows when
  the dialog opens. The veterinarian can deselect, reselect, clear, or replace
  them, and completion reconciles the final catalog set. Retained row metadata
  and free-text diagnoses are preserved; cancel still discards the draft.
- Local verification passed focused ESLint, TypeScript, documentation links,
  diff checks, and the webpack production build. The two focused classification
  scenarios passed. In the combined 60-scenario chart run, 58 passed directly;
  the two unrelated Order scenarios that timed out or lost follow-up state both
  passed on their immediate isolated rerun.

## 2026-11-29 Diagnosis Catalog V2 Expansion

Requested directly by the product owner: the classification search had too few
systems, disease groups, and diagnoses, and workspace catalogs must follow the
parent master. This supersedes the exact twelve-diagnosis shape above.

- Catalog v2 holds 16 systems, 54 disease groups, 257 diagnoses, and 257 primary
  links. The 24 pilot records and 12 pilot links are preserved unchanged. The
  content is synthetic and is not a reviewed clinical terminology.
- Source of the release is
  `tests/fixtures/clinical-master-diagnosis-catalog-v2-taxonomy.json`, expanded
  by `scripts/generate-clinical-master-diagnosis-catalog-v2.mjs` into
  `tests/fixtures/clinical-master-diagnosis-catalog-v2-authoring.json`.
- Migration `20261129075632_diagnosis_catalog_expansion_follow_master.sql`
  replaces the fixed 6/6/12/24 counts in the diagnosis publisher and adopter
  with structural checks, and the publisher now adopts each new release into
  the three allowlisted workspaces in the publishing transaction.
  `clair-foreign-demo` stays excluded. Customized catalog rows keep the existing
  `review_required` behavior.
- Local rehearsal: pilot release plus three adoptions, v2 rejected before the
  migration, v2 published after it with 257 rows adopted per workspace,
  idempotent retry, rejected incomplete-link payload leaving no release, and
  the non-allowlisted workspace still denied.
- Remote: the migration was applied as an exact textual transformation of the
  live definitions, guarded by before/after `md5(pg_get_functiondef)` checks
  equal to the local definitions built from the repository file. Release
  `cm.release.airtable.diagnosis-catalog.v2.diagnosis-runtime-v1` (release no.
  103, fingerprint
  `a748de30c29cf092124bb7a6d1c366ad00b30f634900945a1018511fbeedde94`, identical
  to the local adapter payload) was published. Readback: master 70 categories,
  257 diagnoses, 257 links; each allowlisted workspace has 257 active synced
  catalog rows and 257 primary classifications; the 79 existing encounter
  diagnosis rows are unchanged.
- Production readback in the Cheongdam workspace classification dialog showed
  16 systems, 54 disease groups, and 257 diagnoses after a fresh page load. An
  already open page keeps its cached 12-row catalog until reload.
- Airtable is not updated. Base `applMtgWwOxwPigB8` rejected the first write
  with a workspace record-limit error, and no row was created. Airtable still
  holds the 24 pilot diagnosis records; the repository fixture is the current
  authoring source for diagnosis catalog v2 until that is resolved.
- Follow-up observation, not changed here: the dialog lists systems and disease
  groups alphabetically and ignores the master `sortOrder`.

## 2026-11-29 Classification Search Master Order

- Migration `20261129080940_diagnosis_catalog_search_master_order.sql` orders
  the `systems` facet by master sort order and the `diseaseGroups` facet by
  system order and then group order. Names remain the tie-breaker. Diagnosis
  rows, paging, permission checks, and grants are unchanged.
- Local: called as an active Cheongdam member, the RPC returned the 16 systems
  and the digestive disease groups in master order.
- Remote: applied as an exact textual transformation of the live definition
  with before/after `md5(pg_get_functiondef)` guards equal to the local
  definition built from the repository file. The production catalog route
  returned systems and disease groups in master order for the Cheongdam
  workspace.
