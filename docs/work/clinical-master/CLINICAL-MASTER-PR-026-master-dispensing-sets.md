---
id: "CLINICAL-MASTER-PR-026"
type: "Work Item"
title: "Master Dispensing Sets"
description: "Adds immutable master dispensing set versions, publishes 47 dispensing sets with 11 new master dispensing orders and Korean names for 19 existing ones, and applies them to the Cheongdam workspace."
status: "human_review"
area: "clinical-master"
priority: "P0"
tags: [clinical-master, dispensing, order-set, release]
source_docs:
  - "supabase/migrations/20260906120152_clinical_master_lab_compositions.sql"
  - "docs/work/clinical-master/CLINICAL-MASTER-PR-017-evidence-grounded-dispensing-order-master.md"
  - "docs/work/clinical-master/order-execution-defaults/WP-03-dispensing-product-preparation-and-actual.md"
  - "docs/engineering/operations/release-environment-policy.md"
dependencies:
  - "CLINICAL-MASTER-PR-025"
updated: "2026-12-16"
---

# Master Dispensing Sets

## Goal

The owner can add a dispensing set (e.g. `급성 구토`) from the chart order modal in Cheongdam. The set is defined once in the master order DB and every workspace that adopts it gets the same bundle.

## Background

Owner decisions on 2026-12-16:

- A set is a bundle of existing master individual orders. It references them and does not create new drugs.
- Sets live in the master order DB, not only in Hospital Admin. Master first, then Cheongdam.
- 47 sets. Missing individual orders are added to the master first.

Findings (hosted demo DB `qmerxgzrwaaahpkhjqlc`, read-only):

- The master has set versions only for lab (`master.lab_composition_versions`). There is no master dispensing set.
- Cheongdam's active order sets are 29 lab sets. Dispensing/medication test sets are inactive.
- 11 drugs used by the set list are not master orders. 7 exist as Cheongdam `workspace_custom` orders, 4 (ondansetron, sucralfate, tramadol, trazodone) exist nowhere.
- 19 active master dispensing orders (`cm.order.dispensing-wp03.*`) have only an English name and show as raw keys in Cheongdam.
- 108 VMD-backed master dispensing orders are `pending_activation` in Cheongdam.

Set list: `/mnt/project-files/dispensing-sets/set-list-v3.md` (project files); machine-readable form in `scripts/generate-pr026-dispensing-sets-release.mjs`.

## Scope

1. Migration `20261216090000_clinical_master_dispensing_sets.sql`
   - `master.dispensing_set_versions` and `master.dispensing_set_release_payloads`, immutable.
   - `private.publish_clinical_master_release` accepts an optional `dispensingSets` array. Records in the same payload are published first, then every member is pinned to the current revision of a published `cm.path.dispensing` master order.
   - `public.clair_apply_dispensing_set` compiles one version into a workspace order set (`setCategory = 조제`, included-order sum, fixed quantity 1). Every member must be an active catalog row adopted from the pinned revision.
   - `public.clair_list_master_dispensing_sets` read.
2. Release payload (one release): 11 new master dispensing orders (WP-03 synthetic preset pattern, Korean preferred name), revision 2 of the 19 WP-03 orders with a Korean preferred name, 47 set nodes.
3. Cheongdam: adopt the release, activate the members the sets use, apply 47 sets.

## Out Of Scope

- Hospital Admin UI for master dispensing sets.
- Clinical validation. Combinations and defaults are demo drafts (`clinicalUseAllowed = false`).
- Other workspaces.

## Gates

- Applying the migration, publishing the master release (immutable) and changing Cheongdam data need the owner's explicit approval right before each step.

## Done Criteria

- Local replay: migration applies; publishing a payload with `dispensingSets` pins members; a missing member, a non-dispensing member, and a retried payload with a different graph fail; apply compiles a workspace set and rejects a stale pin.
- Hosted: 47 active `조제` sets in Cheongdam, each child an active master-backed catalog row; the order modal lists them.

## Verification

Local replay 2026-12-16 (Supabase CLI Postgres 17, all migrations replayed; prod-data backfill statements in earlier migrations skipped as expected). Base: the WP-09 release payload reduced to 127 dispensing orders and their dependencies.

- Publish with `dispensingSets`: a new order (`cm.order.dispensing-cd01.*`, Korean preferred name), a WP-03 order at revision 2 with a Korean preferred name, and a set pinning both plus an existing VMD order. Members pinned to the revision current after the same release (WP-03 order pinned to 2).
- Same payload retried: idempotent. Same release key with a changed set: `dispensing_set_release_retry_conflict`. Unknown member: `dispensing_set_member_order_missing`. Adding sets to an existing release: `dispensing_set_release_late_attachment`. No default-included member: `invalid_dispensing_set_graph`.
- Adoption into Cheongdam shows the Korean names on the catalog rows (`피모벤단 1.25mg 정`).
- Apply with a `pending_activation` member: `dispensing_set_catalog_pin_stale`. After activation: active `조제` set, children in member order with `defaultSelected` from the set, included-order sum. Same request id: same result. New request with a stale expected revision: `dispensing_set_revision_conflict`.
- The applied set appears in `clair_list_order_catalog_chart_search_v2` (order modal source).

Full release (`scripts/generate-pr026-dispensing-sets-release.mjs`, artifacts in `docs/work/clinical-master/artifacts/pr-026/`), local replay from reset:

- Publish: 30 records (11 new, 19 renamed at revision 2) and 47 sets, 70 distinct members. No dependency records needed in the payload.
- `cheongdam-apply.non-applied.v1.sql` as a Cheongdam hospital admin: adopt, accept 19 source updates, Korean names on 19 rows, prices on 11 new rows, activate members, apply 47 sets. Result: 47 active `조제` sets, 113 children, all active, 85 default-selected.

Notes for the hosted run:

- A new master revision of an order must also raise its execution preset revision and recompute `contentSha256`.
- Name kinds allowed: `preferred`, `alias`, `abbreviation`, `legacy`.
- Workspace adoption accepts only the latest release.
- New master orders arrive in Cheongdam without a price and as `pending_activation`.
- Accepting a source update does not rewrite the workspace name, so the 19 Korean names are set on the Cheongdam rows directly.
- The Hospital Admin edit RPC requires workspace-preset metadata (ingredient, price basis) that master-backed rows lack, so names, prices and activation use guarded direct updates (PR-019 precedent), count-checked in one transaction.
- Prices of the 7 reused orders come from the Cheongdam custom rows; ondansetron 1,650, sucralfate 660, tramadol 880, trazodone 770 KRW are authored.

Hosted run 2026-12-16 (owner approved each step in the thread):

- Migration `20261216090000_clinical_master_dispensing_sets` applied; history row inserted by hand.
- Release #104 `cm.release.dispensing-sets.2026-12-16.v1` published: 30 records, 47 sets.
- First Cheongdam apply rolled back in full: 41 members are UK VMD orders with dispensing profiles, and `private.clair_set_dispensing_catalog_gate` refuses activation without clinical use approval (profile, product, Korean review, KR regulatory, ingredient pairing, species and evidence assertions approved, plus an approved clinical review). Local replay did not include these profiles, so it missed this gate.
- Owner decisions: clinical review done by veterinarian 이수지; record Korean translation, product and KR authorization as approved; replace phenobarbital (KR controlled) in `epilepsy-maintenance` with imepitoin (`cm.order.dispensing-v1-uk-vmd-a008340`).
- `artifacts/pr-026/cheongdam-apply-with-approval.applied.v2.sql`, one transaction, dry run first (rolled back with `pr026_dry_run_ok`), then applied:
  - Cheongdam adopts v1, accepts 19 renamed orders, sets 19 Korean names and 11 prices.
  - Release #107 `cm.release.dispensing-sets.2026-12-16.v2`: the 41 member orders at a new revision with a Korean preferred name, and 47 sets at revision 2.
  - New immutable approval revisions per member (nothing existing updated): product, ingredients, species, handling, evidence assertions, KR regulatory profile, dispensing profile, clinical review with reviewer 이수지 (`owner_attested_veterinarian_review`).
  - Clavaseptin 50 mg had no extracted ingredient strengths; the new revision records amoxicillin 40 mg + clavulanic acid 10 mg per tablet (product SPC).
  - Cheongdam adopts v2, rebinds the 41 rows' lineage in one update each with an audit row (20260906135526 precedent), activates members, applies 47 sets.
- Result: 47 active `조제` sets in Cheongdam, all listed by `clair_list_order_catalog_chart_search_v2`. 43 catalog rows now have `clinical_use_allowed`.
- Left as is: older pending `changed` master updates for the 41 orders (as after the 2026-09-06 rebind).
- Set 47 `당뇨 관리` stays insulin only (owner confirmed 2026-12-16).

Set names, 2026-12-16 21:09 KST (owner request: 조제 sets could not be told apart from lab sets in the order modal):

- `artifacts/pr-026/cheongdam-rename-sets.v3.sql`, dry run first, then applied: release #109 `cm.release.dispensing-sets.2026-12-16.v3` publishes the 47 sets at revision 3 with ` 조제 세트` appended to `displayName` (members and pins unchanged, asserted). The publisher needs at least one record, so the payload carries imepitoin unchanged; its revision did not move and Cheongdam adoption created no updates.
- Cheongdam re-applies each set against its current revision. Result: 47 active sets named `… 조제 세트` (set and billing name), visible under the 세트 tab of the chart order modal (checked in production). The other active sets in Cheongdam are the 29 lab sets.
