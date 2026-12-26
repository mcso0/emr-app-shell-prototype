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

Species bug found 2026-12-16 (chart save failed for a dog with `발치 후 조제 세트`):

- 16 of the 47 sets contain a member whose product is licensed for the other species only (for example Metaxx chewable for cats in `발치 후`, Cerenia tablets for dogs in `급성 구토`). Set publish and apply only checked set species, not member species.
- Set preview did not gate members by species, but the order row trigger raises `clinical_master_dispensing_species_incompatible`, so the whole chart draft save failed and the set stayed `미입력` with no children.
- Fix `20261216130000_order_set_species_compatible_leaves`: set expansion leaves master dispensing members that do not fit the patient's species unselected, rejects an explicit selection with `order_set_member_species_incompatible`, and reports `speciesCompatible` per item. The chart set dialog disables those items and names the product's species.
- 8 affected sets are single-species (개 고혈압, 개 식욕부진, 개 정기 구충, 고양이 만성 신장병, 고양이 식욕부진, 고양이 정기 구충, 연부조직 수술 후 퇴원, 판막질환 B2); 8 are dog-and-cat sets, which the fix makes usable.
- Owner decision (12/16): in the single-species sets, replace the product with one licensed for the right species. Pending: product choice and a new set release.

v4 species fix (prepared 2026-12-16, owner approved the product list):

- `scripts/generate-pr026-v4-species-fix.mjs` → `artifacts/pr-026/release.v4.json` and `cheongdam-apply-species-fix.v4.sql`.
- 7 new synthetic orders (cd01 pattern): Metacam 1 mg chewable (dog), Milbemax small dog, amlodipine 5 mg (dog), mirtazapine 15 mg (dog), Fortekor 5 mg (dog), Profender spot-on 0.7 mL (cat), FortiFlora feline 1 g (cat). Demo prices in the script.
- 14 sets at revision 4: single-species sets swap in the right-species product; dog-and-cat sets add the other species' counterpart (set expansion picks the one that fits the patient). Cat sets swap optional Cerenia for ondansetron.
- The apply script checks the payload md5, then after applying: every set species has a fitting default member and no single-species set holds another species' product.
- Hosted dry run passed (rolled back with `pr026_dry_run_ok`, 14 sets).
- Migration `20261216140000_order_set_species_gate_all_dispensing`: the species gate covers every dispensing leaf, not only profile-backed ones, so a cat does not get the new dog Metacam (no dispensing profile).

Set save still failing after the species fix (found 2026-12-16 21:55 KST):

- Hosted Postgres log: every chart set save since `20261216130000` ends at commit with `order_set_snapshot_items_invalid` from `private.clair_b3_assert_set_child_lineage` (line 367). The set parent stays `미입력` with no children. This affects every set, lab sets included; no set row has been saved since 12/7, so it went unnoticed.
- Cause: the species fix added `speciesCompatible` to each expanded item (40 keys). The draft/confirm save stores expanded items verbatim as `applied_snapshot.items`, and the lineage trigger accepts exactly the 39 known item keys.
- Fix `20261216150000_order_set_species_flag_preview_only`: emit `speciesCompatible` only for `p_operation = 'preview'` (the add-order dialog). Saved snapshots keep the schemaVersion 1 shape. No client change.
- Hosted rehearsal (one DO block, rolled back): with the patched function, `clair_save_chart_order_draft_for_chart` for 콩이 (dog) saved `알레르기성 외이염 조제 세트` (2 children) and `발치 후 조제 세트` (3 of 4 children, the cat-only product left out) as drafts with filled detail inputs, and `set constraints all immediate` passed. Preview still returns 40 keys.
- Pending: owner approval to apply the migration to the hosted DB and merge.

v5 memo cleanup (prepared 2026-12-18, production review A #1·#2):

- Problem: the 19 WP-03 orders showed the placeholder guardian note `합성 데모의 전달 메모 입력 예시 · 실제 투여 지시가 아님` and developer definitions as the compounding note (for example `완전한 정제 계수; 분할 가능성을 가정하지 않음`); the 18 CD-01 orders showed `합성 데모 계수; 체중별 임상 처방값이 아님` as the compounding note. All of it reaches the dispensing instruction.
- Owner decision (12/18): replace with short practical sentences, publish a new master version, apply to Cheongdam, and also clean the text in chart orders that already carry it.
- `scripts/generate-pr026-v5-memo-cleanup.mjs` → `artifacts/pr-026/cheongdam-memo-cleanup.v5.sql`. The new sentences live in the script and match each order's existing demo defaults.
- The SQL reads each order's current master snapshot, publishes revision+1 with only `compoundNote`/`guardianNote` changed (preset revision+1, content hash recomputed), republishes the 43 dispensing sets that pin these orders at revision+1 (same definition, so apply can pin the new order revisions), adopts in Cheongdam, accepts the 37 source updates, and re-applies the 43 sets.
- Chart orders: rewrites `orders.detail_inputs`, open task plans (`order_tasks.effective_snapshot`) and queue copies (`order_fulfillment_work_items.source_snapshot`), only where a note still equals the old master text. Claims are cleared for this step so no change notification is sent. History stays as recorded: `confirmed_snapshot` (DB-immutable), `applied_snapshot` (hash-pinned lineage), order events, instruction snapshots, preset lineage cells, cancelled/completed tasks.
- Hosted dry run passed (rolled back with `memo_dry_run_ok`): 37 records, 43 sets, 37 source updates accepted, chart orders 8, open tasks 11, queue copies 6, no old text left in Cheongdam's catalog, orders or open tasks. Side effect, as with v2/v4: 37 `clinical_master_update_available` hospital-admin notifications.
- Not covered: the other workspaces (`clair-demo`, `clair-foreign-demo`, `workspace-clinical-master-pilot-v1`) keep the old text until they adopt v5.
- Applied to the hosted DB on 2026-12-18 12:20 UTC (21:20 KST) with owner approval (`memo.dry_run=off`): release `d5ebc20b-aff8-4ab4-a3a6-44fad7c18ecf`. After: no old text in Cheongdam catalog rows, chart order inputs, open task plans or queue copies; 47 dispensing sets active; 37 `clinical_master_update_available` notifications, no order change notifications.

v6 memo follow-up (prepared 2026-12-18, production review follow-up):

- Problem: single-dose UK VMD guardian notes read `정해진 시간에 1회 0.5정씩 1회, 1일간 투여하세요.` (13 orders), and the compounding notes of all 108 UK VMD orders start with the English product name (`Prednicare 1 mg Tablets: 총 정수와 …`).
- Owner decision (12/18): both the Korean and the English name are needed in practice. The item column of the dispensing instruction shows `국문명 · English product name` (from the order's dispensing lineage), and the memo carries no name. Single-dose notes read `0.5정을 한 번 투여하세요.` (otic: `해당 귀에 1회분을 한 번 넣고 …`, spray: `입안 지정 부위에 한 번 분사하세요.`). `scripts/generate-dispensing-master-presets-v1.mjs` follows the same rules.
- `scripts/generate-pr026-v6-memo-followup.mjs` → `artifacts/pr-026/cheongdam-memo-followup.v6.sql`. New texts are computed from each current master text by these rules and checked against the expected counts (108 / 13).
- UK VMD orders are bound to dispensing profiles that name the exact order revision (`clair_set_dispensing_catalog_gate`), so v6 also adds profile revision+1 per order (same product and statuses) and, for the 41 profiles with an approved clinical review, carries that review forward with `carriedReason: note_wording_only`. Catalog rows are rebound in one audited update each (v2 precedent), then the source updates are accepted.
- Chart orders are rewritten first: a UK VMD order's `detail_inputs` can only change while its catalog row is still at the order's catalog revision (`orders_zz_dispensing_lineage_gate`). Two PR-024B test orders on the workspace-local item `pr024b-dispensing-set-compatible` keep their copied Cerenia note.
- Hosted dry run passed (rolled back with `memo_dry_run_ok`): 108 records, 41 sets, 108 source updates accepted, chart orders 5, open tasks 9, queue copies 5; 108 `clinical_master_update_available` notifications as side effect.
- Finding (not changed): after any master update to a profile-bound UK VMD order, existing chart orders of that item keep the older catalog revision, and the lineage trigger rejects a `detail_inputs` update that keeps it. Whether the chart edit path moves the revision was not checked.
- Applied to the hosted DB on 2026-12-18 13:01 UTC (22:01 KST) with owner approval (`memo.dry_run=off`): release `df468991-afac-4a5c-a2db-64517f1e7b98`. After: no English-prefixed compounding notes or `1회, 1일간` guardian notes in Cheongdam dispensing catalog rows; 41 UK VMD rows still clinical-use allowed; 47 dispensing sets active; 108 `clinical_master_update_available` notifications.
