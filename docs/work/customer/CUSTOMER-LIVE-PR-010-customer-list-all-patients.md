---
id: "CUSTOMER-LIVE-PR-010"
status: "human_review"
area: "customer"
priority: "P1"
target_pr: "Customer list reads every active patient"
source_docs:
  - "docs/engineering/auth-security/auth-login/reception-patient-guardian-lookup.md"
dependencies:
  - "CUSTOMER-LIVE-PR-009"
updated: "2026-12-24"
---

# Customer List Reads Every Active Patient

## Problem

The customer list used the reception search reader with an empty query. That reader returns the first 25 active patients by name, and its DB function allows 50 at most. Patients after that, and guardians linked only to them, did not appear, were not counted and could not be found by the list's own search.

On 2026-12-22 the hosted database had 54 patients over 9 workspaces. The largest workspace, Cheongdam, had exactly 25 active patients, so nothing was hidden yet. The 26th patient would have been.

## Change

- New read-only function `clair_list_workspace_patient_profiles`: keyset pages of up to 1,000, `patient:view` checked in the DB, `authenticated` execute only.
- The lookup route serves it with `scope=all`. Search requests from reception, registration and command search are unchanged.
- The customer list reads pages until none remain. A failed page shows the read error, not a partial list.
- The table shows 50 rows a page with the existing footer buttons. Search, filter, sort and counts cover all patients.
- Row building looks up linked records by id instead of scanning every guardian and link per row.

## Release Order

1. 승욱 approved the migration, merge and Production release on 2026-12-24.
2. `20261224104942_workspace_patient_profile_pages.sql` was applied to the hosted database on 2026-12-24. Read back for Cheongdam as an active admin: 25 of 25 active patients, in one page and in pages of 10. A caller without membership is refused and `anon` cannot execute it.
3. Merge and deploy the app. Without the function the new customer list shows its read error.

Rollback: roll back the app first, then `drop function public.clair_list_workspace_patient_profiles(text, integer, text, text, uuid);`.
