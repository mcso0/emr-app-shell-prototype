---
id: ENGINEERING-DB-PR-004
status: human_review
area: engineering
type: Work Item
title: Remove historical data dependencies from clean migration replay
description: Separate fresh schema reconstruction from historical synthetic rollout assumptions.
tags: [supabase, migrations, replay, follow-up]
---

# Clean Migration Replay

## Goal and Evidence

Reconstruct an empty Supabase project without automatic API grants and without
copying remote data. At `aa26f7c424967a627be498a48f47820562a8702b`, transactional
replay passed 199 of 310 files and stopped at
`20260826160000_clinical_master_dispensing_service_review.sql`: its unconditional
insert assumes an existing `clair-demo` workspace and a specific master release.
The normal seed.sql runs after migrations and cannot satisfy this dependency.

Diagnostic-only synthetic workspace/release prerequisites allowed investigation
of later files. Pricing required exactly 108 adopted dispensing rows; presets
required specific profiles. The diagnostic continuation recorded 25 failed files,
including cascaded missing-object/patch-anchor errors, not 25 independent bugs.
Do not weaken assertions or fabricate catalog records to label replay successful.

## Proposed Scope and Done Criteria

- Classify schema changes, historical one-time data transformations, and required
  synthetic bootstrap data; inspect existing seed and reviewed fixture sources.
- Choose a safe fresh-install strategy while preserving already-applied migration
  history and deployed behavior. A final additive migration cannot repair a failure
  that occurs earlier in replay.
- Run all migrations and approved seeds on a disposable empty platform without
  default grants; then validate intended ACL/RLS, representative RPCs, isolation,
  and unchanged existing-project upgrade behavior.
- Keep real data import, remote mutation, and clinical/business rule changes out.

## Authorization and Related Work

Recording only was authorized at first. On 2026-12-16 승욱 approved the repair
strategy below, its local implementation and verification, and a pull request
without merge. On 2026-12-24 승욱 approved merging PR #1281 once it was re-checked
on the latest `main`. Remote Supabase work and real data stay out of scope.
Existing [DEN-458](../demo-data/DEN-458-local-supabase-replay-hardening.md)
covers local tool diagnostics/readback and explicitly excludes schema/migration
changes; this item owns the newly demonstrated historical-data dependency.
[DB-PR-002](ENGINEERING-DB-PR-002-fulfillment-rls-helper-grant.md) is independent.
[DB-PR-003](ENGINEERING-DB-PR-003-public-table-rls-replay-gap.md) tracks RLS parity.

## Diagnosis (2026-12-16, base `2aaca781`, 356 migrations)

Replay on an empty disposable stack failed in only seven files. Each failure is a
one-time data rollout to the synthetic review workspaces that needs a master
release the private publisher created on hosted; no migration creates it.

| File | Needs |
| --- | --- |
| `20260826160000_clinical_master_dispensing_service_review` | release `78a57bf0…` (PR-017 dispensing catalog) |
| `20260826190000_clinical_master_dispensing_service_review_pricing` | the 108 Cheongdam rows of that release |
| `20260826200000_clinical_master_dispensing_master_presets` | that release's dispensing profiles (FK) |
| `20260826202000_clinical_master_dispensing_preset_frequency_normalization` | the 108 presets |
| `20260826235500_clinical_master_dispensing_catalog_human_names` | catalog rows of that release |
| `20260831064944_clinical_master_order_execution_presets` | the 108 current presets |
| `20260901131810_clinical_master_beta_order_activation` | release `647629e9…` (release 50) |

After those, `seed.sql` failed in three places because it had not run since late
August: multi-chart `chart_id_required` (`20260908211856`), the work-item
assignment shape check (`20260903003949`), and the intended-assignee event
trigger (`20261102100000`, `task_event_identity_mismatch`).

Rejected alternatives: a squashed baseline (diverges from hosted history and needs
a hosted schema dump) and an early bootstrap migration (an out-of-order version on
hosted, and it would have to invent master records).

## Implemented Strategy

- Each of the 13 data blocks in the seven files starts with one condition: skip
  only when the historical release and the `clair-demo` workspace are both absent.
  That is the state of a database rebuilt from migrations, because only
  `seed.sql` adds `clair-demo`, after every migration (`workspace-clair-cheongdam`
  already exists by then, so it cannot serve as the signal). Any other database
  runs every statement and check unchanged. The change only adds lines: no line,
  version, or file name was edited, removed, or added in `supabase/migrations/`.
- The two generator templates (`scripts/templates/dispensing-master-presets*.tmpl`)
  carry the same condition; both generators reproduce the edited files byte for byte.
- `seed.sql`: chart notes are written after their orders, so the orders stay
  legacy chart-less rows; work items record `assigned_by_user_id`/`assigned_at`
  with the `20260903003949` backfill rule; the DEN-194 order assignees are set
  after their work items exist, as for orders that predate `20261102100000`.
- `tests/supabase-fresh-replay-ordering.spec.ts` checks the condition in each
  file and the seed ordering.

A database rebuilt this way has the full schema but none of the historical
dispensing review data: no service-review events, 108 presets, synthetic prices,
or release-50 activation batch.

## Verification (2026-12-16)

Disposable local stack `clair-pr004-replay` (Supabase CLI 2.122.1, ports 563xx).
The main local stack was not touched.

- `npx --yes supabase@2.122.1 db reset --local --yes`: exit 0, 356 migrations and
  `seed.sql` applied; `migration list --local` shows 356 local = 356 applied.
- `supabase/snippets/demo_seed_inventory_readback.sql`: 29 of 29 areas pass,
  `baselineFailureCount` 0, `knownGapCount` 0.
- Seeded-DB SQL contracts pass: `encounter_multi_chart_{actual,author,diagnosis,security,soap}_contract.sql`,
  `fulfillment-rls-helper-grant.sql` (foreign workspace, inactive member, anon and
  service denied), `notification-waiting-threshold-idempotency.sql`.
  `dispense-legacy-boundary.sql` is a runner-specific contract with its own
  `hospital-a` fixture and is not applicable to a seeded database.
- RPC/RLS spot checks: anon gets 0 rows from `patients`/`workspaces` and an empty
  reception lookup; the clair-demo front desk finds the seeded patient; a technician
  lists 2 lab and 4 treatment work items; the foreign-workspace admin gets an empty
  lookup, 0 catalog rows and `workspace_membership_missing` from chart queue and
  work items; an inactive member sees no workspace.
- Fail-closed check: with `clair-demo` present and the release absent, 12 of the 13
  guarded blocks raise their original errors (FK, `…_count`, `…_release_mismatch`);
  the remaining `$migration$` block in `20260831064944` already accepts 0 targets.
- Static specs: 76 passed across the five migration specs for these files, the
  seed-contract specs, and the fresh-replay spec; `local-synthetic-password.test.mjs` passed.

Existing projects: the CLI records applied versions only and never re-runs them,
and no version changed, so hosted and older local databases upgrade as before.

Re-check on 2026-12-24 with `main` at `f2394e3b` merged in (nine newer migrations),
on a disposable stack `clair-pr1281-replay`: `db reset --local --yes` exit 0 with 365
migrations (latest `20261224104942`) and the seed; readback `baselineFailureCount` 0
and `knownGapCount` 0; the seven SQL contracts above pass; anon reads 0 rows from
`patients` and `workspaces`; 79 static specs and 6 Node tests pass. The RPC spot
checks and the fail-closed check were not repeated because their files did not change.
`main` then moved to `f02f9404` (one more migration, `20261222143000`). It was merged in,
and the PR's required check and Preview were run again on the new head before merging.

## Remaining

- An older local database whose history lists these files without their tables
  still cannot be repaired by `migration up`; rebuild it with a backup and
  `db reset`, which removes local-only data.
- `seed.sql` fulfillment rows stay legacy-shaped (no `order_tasks`); a
  task-shaped fixture is separate work.
- `scripts/test-fulfillment-rls-helper-grant.mjs` still replays only the first 199
  files by design and was not changed.

## Sources

- [First failed migration](../../../supabase/migrations/20260826160000_clinical_master_dispensing_service_review.sql)
- [Pricing assertion](../../../supabase/migrations/20260826190000_clinical_master_dispensing_service_review_pricing.sql)
- [Seed configuration](../../../supabase/config.toml)

No remote Supabase action or real data import was performed.
