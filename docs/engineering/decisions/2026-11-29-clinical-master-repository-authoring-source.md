---
id: ENGINEERING-DECISION-CLINICAL-MASTER-REPOSITORY-AUTHORING-SOURCE
type: Architecture Decision
title: "ADR: Repository files are the clinical master authoring source"
description: "Records the technical context, decision, consequences, and verification for authoring CLAiR clinical master data in repository files instead of Airtable."
status: approved
area: engineering
doc_type: adr
tags: [clinical-master-data, authoring, airtable, supabase]
related_work:
  - "CLINICAL-MASTER-PR-015"
supersedes: []
superseded_by: []
last_updated: 2026-11-29
---

# ADR: Repository files are the clinical master authoring source

## Context

The clinical master was designed with Airtable as the authoring and review
surface and a validated server publisher as the only writer of canonical
records. In practice the Airtable base stopped being the working source:

- The base reached its workspace record limit. On 2026-11-29 it rejected the
  first write of the diagnosis catalog v2 expansion and no row was created.
- Releases after the operational master v3 were already produced by repository
  generator scripts and reviewed fixtures, with Airtable updated afterward or
  left write-disabled.
- Repository files give versioned history and pull-request review at no cost
  and with no record limit.

## Decision

Repository files are the authoring source for CLAiR clinical master data.
Decided by the product owner on 2026-11-29.

- A master change is authored as a reviewed source file plus its generator
  script, and reviewed through a pull request.
- The normalized `clinical-master-airtable-authoring/v1` envelope stays the
  interchange format between authoring files and the publish adapters. Its name
  is kept for compatibility; it no longer implies an Airtable base.
- The private server publisher remains the only writer of canonical IDs,
  revisions, and releases. Publishing to a shared Supabase project and adopting
  into workspaces keep their existing approval gates.
- Airtable base `applMtgWwOxwPigB8` is a frozen legacy mirror. It is not
  deleted, is not updated for new releases, and is never read by a publisher or
  the runtime.

Current diagnosis sources:

| Purpose | File |
| --- | --- |
| Reviewed source | `tests/fixtures/clinical-master-diagnosis-catalog-v2-taxonomy.json` |
| Generator | `scripts/generate-clinical-master-diagnosis-catalog-v2.mjs` |
| Generated authoring envelope | `tests/fixtures/clinical-master-diagnosis-catalog-v2-authoring.json` |

To change the diagnosis catalog: edit the reviewed source, give the generator a
new release key, regenerate the envelope, update the focused test counts, and
merge the pull request. Publish the release only with approval for that remote
write. A published diagnosis release is adopted by the allowlisted workspaces
in the publishing transaction.

## Consequences

- No spreadsheet-style editing surface exists. Non-developer editing needs a
  later in-product master administration screen.
- Statements in older clinical master documents that describe Airtable as the
  authoring surface are historical. The target architecture and the authoring
  export contract point to this decision.
- The order, laboratory, and dispensing masters keep their existing generator
  scripts and fixtures as the authoring source. This decision does not
  consolidate them into one current-state dataset and does not prove that the
  hosted master can be rebuilt from repository files alone; that audit is
  separate work.
- Airtable still holds 24 pilot diagnosis records and differs from the
  published catalog of 257 diagnoses. This difference is accepted.

## Verification

- Diagnosis catalog v2 was published from the repository envelope without
  Airtable: release `cm.release.airtable.diagnosis-catalog.v2.diagnosis-runtime-v1`
  on the hosted project has the same fingerprint as the local adapter payload.
- `tests/clinical-master-diagnosis-runtime.spec.ts` checks the generated
  envelope and the adapter output.
