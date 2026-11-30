---
id: CHART-PR-043
status: human_review
area: chart
priority: P0
updated: 2026-11-30
source_docs:
  - docs/product/domain/reception-chart-billing-lifecycle-draft.md
  - docs/product/domain/outpatient-workflow-state-model.md
  - docs/product/domain/encounter-multi-chart-contract.md
  - docs/product/domain/workspace-auth-permissions.md
  - docs/engineering/operations/release-environment-policy.md
  - docs/engineering/operations/production-release-pr-to-main-runbook.md
---

# Reception, Chart, And Billing Lifecycle Redesign

## Goal

Implement the owner's lifecycle model: a 접수 has no completion, a 차트 alone
decides what can be written in it, and a 수납 건 never changes a chart or a 접수.

## Background

- Source model: `docs/product/domain/reception-chart-billing-lifecycle-draft.md`
  (owner draft, 2026-11-30). Section 11 gives the stage order and the data
  transition.
- Problems on `main` `df3f4420`: `진료 종료` cannot be passed because no control
  completes a chart; paying an invoice sets the encounter to `completed` and
  locks unfinished charts; chart labels show encounter state.
- Production read check on 2026-11-30: `GET /chart/completion` returned 403
  `workspace_membership_missing`. Code reading shows that route passes no
  database permission adapter. Not verified beyond the response.

## Authorization

승욱, 2026-11-30, in chat, before going offline:

- "구현에 들어가도 된다고 판단되면, 구현에 들어가. 조건은 너가 구현 순서 및 전환
  방법을 작성 완료했다가 기준이야."
- "필요한 db나 백엔드 관련 승인도 미리 줄게. 진행하는 데 필요한 승인은 다 오케이야."
- "다하고 머지까지해. 그 다음 배포 된 운영에서 제대로 구현되었는데 검증하고 결과
  보고해."
- "만약 승인 때문에 못 넘어가면, 일단 거기서 멈춰."
- Later: "승인 필요하면 승인. 로그인 필요하면 로그인 권한 줄테니 로그인해."

Applied as bounded conditional approval for this work item only: hosted
migrations and the data transition it needs, the reopen rule he defined, PR
merge to `main` after checks pass, and write checks on synthetic data in
Production. Automatic Preview is held (RELEASE-OPS-PR-005), so each PR merges
without a Ready Preview under this approval, as the recent PRs did. Not covered:
paid resources, real customer data, other work. The agent does not type
passwords; an expired Production session stops that check.

## Stages

Each stage is one PR to `main` and one Production check.

### Stage 1: complete one chart (client only)

Scope:

- `차트 작성 완료` completes the active chart through the existing
  `PATCH /chart/encounter-charts` route (`clair_sign_encounter_chart`).
- When the chart has unconfirmed orders (미확정, 미입력), a notice dialog
  informs the user. It does not block. The orders stay unchanged.
- The screen-reader chart status reports chart state: `작성 중`, `완료`,
  `수정 완료`, and `호출 대기` before the call.
- The `접수 진료 종료` dialog, its handler, and the completion-status read are
  removed from the client.

Out of scope in stage 1: the completion route and `clair_complete_chart` stay
until stage 4. The chart queue and Home still read encounter state, so a
completed chart's visit stays under 진료중 until stage 2. Billing requests stay
enabled on a completed chart until stage 2.

### Stage 2: chart state is the lock (database, server, client)

Split in two PRs.

Design: a called encounter stays `in_consultation`. No path writes `ordered`,
`ready_for_billing`, or `completed` any more, and the transition rewrites the
existing closed rows to `in_consultation` with a log. Existing "encounter is
open" checks therefore keep working unchanged. The consultation queue entry
and `encounters.chart_completed_at` become a projection of chart state: all
charts completed sets the entry to `done`; a reopened or new chart sets it back
to `in_progress`. The chart queue 완료 group, Home progress, the vital write
pair, and the reception queue already read that entry.

2A, the lock and the readers:

- Database: projection helper called from chart sign and chart create;
  payment stops writing the encounter; 접수 취소 and 호출 취소 need no
  confirmed order and no invoice; Home snapshot presence is bounded to today
  and carries the in-progress charts' authors; staff 진료중 needs an
  in-progress entry; `clair_complete_chart` is revoked from app roles; data
  transition from draft section 11.3.
- App: Home counts follow the draft section 10 default and the chart's 진료의
  sees the visit in `내 업무`; cancel and call-cancel show the new refusals;
  the reception badge shows `완료` for a visit whose charts are all completed
  (draft section 10 default); mock mode follows the same projection.

2B, reopen and billing:

- Authorized reopen with a reason and a preserved snapshot replaces
  `완료 차트 수정`. Rule: `chart:update` and one of the encounter's 주치의, the
  chart's 진료의, permission role `소유자`/`관리자`, legacy `hospital_admin`,
  job position `hospital_director`. No new permission key.
- A completed chart refuses order confirm, edit, cancel, and re-request.
  Fulfillment execution continues.
- Billing requests exclude orders of a completed chart.
- Edits after the chart's creation date keep one snapshot per day (SOAP row
  and diagnoses).

Not changed: finishing 조제 or 처치 work links that order to an invoice without
a vet request (existing behavior, also on a completed chart).

### Stage 3: additions

- Add a chart to a past encounter.
- Chart revision viewer (agent default from draft section 10).

### Stage 4: cleanup

- Remove the completion route, `clair_complete_chart`, and unused transitions.
- Update the approved contracts listed in draft section 12.

## Development Method

- Clean worktree from `origin/main`; one branch per stage; the orchestrator
  alone commits, pushes, runs the dev server, and runs Playwright.
- Investigation, implementation, and review run in subagents with one owner
  per file set.

| Task | Model | Reasoning |
| --- | --- | --- |
| Database inventory, chart client inventory, surrounding modules inventory | Opus | high |
| Tests, CI, docs, seed inventory | Sonnet | medium |
| Stage 1 client implementation | Opus | high |
| Stage 2 migrations and SQL contracts | Fable | high |
| Stage 2 server and client implementation | Opus | high |
| Independent review before each merge | Opus | high |
| Orchestration, specification, verification, release | Fable (parent) | session setting |

- Database changes are written against the hosted definitions, rehearsed in
  the owned local database `chart_lifecycle_rehearsal` (a dump of the local
  development database), and covered by SQL contracts under `tests/sql/`.
- Hosted apply happens before the app merge when the app needs it, and each
  migration stays compatible with the app version that is live at that time.
- Browser checks run in mock-auth mode locally and with the signed-in session
  in Production on the synthetic workspace `workspace-clair-cheongdam`.

## Release Order

Per stage: local gates → PR → required Release Check → hosted migration when
the stage has one → squash merge with head protection → Production Ready
check → scoped Production check.

## Rollback

- App: revert the stage PR.
- Database: each migration file ships with the previous function bodies in
  `supabase/snippets/` as its restore script. The data transition records the
  charts it changed.
- Pre-stage-1 Production deployment: `df3f4420`.

## Remote State

- 2026-11-30: hosted read-only counts. Closed encounters with unfinished
  charts: 0. Cheongdam: 67 `completed` encounters with `signed` charts, 4
  `in_consultation` encounters with unfinished charts.
- 2026-11-30 03:28 KST: stage 2A functions applied to hosted Supabase as
  version `20261129182831` (`chart_state_lifecycle`), after stage 1 was live.
  Preconditions: file sha256
  `8524da3ad0dbc91047cb9a88e34dbac94cd14068a083dc5bb35c76bff0b9bb66`, hosted
  latest `20261129131813`, twelve function md5s equal to their recorded
  values. Readback: all twelve replaced functions and the two new ones equal
  the md5s from the rehearsal database; ACLs as expected;
  `clair_complete_chart` executable by `postgres` only; the transition log
  table exists with RLS and no rows; encounter status counts unchanged
  (`completed` 68, `ready_for_billing` 5, `ordered` 4, `in_consultation` 14).
- 2026-11-30 03:48 KST: stage 2A transition applied to hosted Supabase as
  version `20261129184832` (`chart_state_lifecycle_transition`). Readback
  (aggregates only): all 91 encounters are `in_consultation`; 77 status rows
  logged; no chart was completed by the transition (charts stay 77 `signed`,
  9 `draft`, 1 `autosaved`); consultation entries `done` 67 → 70 and
  `in_progress` 10 → 7; billing entries `done` 1 → 68 and `waiting` 70 → 3;
  70 queue rows and 10 chart-completion rows logged. Consistency checks
  returned 0 rows: all charts completed with an active entry, a chart in
  progress with a `done` entry, a `done` entry without `chart_completed_at`.
  Three `clair-demo` visits that were `ordered` with a `waiting` consultation
  entry keep that entry, as before.
- 2026-11-30 05:30 KST: the stage 2B migration
  (`20261130130000_chart_reopen_and_completed_chart_lock.sql`, sha256
  `bb47bbd94659499af5392e60a817f6ca455cb318031047acaeaae0269f097eff`) was NOT
  applied. Preconditions held (latest hosted version `20261129184832`, eight
  function md5s and ACLs as recorded, `soap_note_revisions.kind` absent). The
  single `apply_migration` call returned `{"status":"declined","message":
  "Migration was declined."}`. Readback confirmed hosted is unchanged. The
  file contains an `alter table` and, inside the replaced diagnosis save
  function, the `delete from` statement that function already has; the tool
  asks the owner to confirm such statements. The call was not retried and the
  SQL was not reshaped to avoid the confirmation. Waiting for 승욱 to confirm
  the apply (or to run the file in the SQL Editor).
- 2026-11-30 10:00-10:15 KST: after 승욱 asked for a retry, the same call with
  the same file content was made twice more, once by the operator agent and
  once by the main session. Both returned the same `declined` message. Hosted
  is unchanged after each attempt (latest version `20261129184832`, 312
  migration rows, no `kind` column, none of the five new functions, SOAP save
  base md5 `9b3cd627c72845070ea06e42f7627c8d`). No confirmation result was
  visible to the session. Three attempts in total; no further retry without a
  confirmation that reaches 승욱. Cause, from the Claude Code documentation: a
  local desktop session does not show this kind of MCP confirmation, so it is
  cancelled without a dialog.
- 2026-11-30 10:32 KST: 승욱 ran the stage 2B file in the Supabase SQL Editor
  (same content, sha256 `bb47bbd9…f097eff`). Readback right after:
  - All thirteen functions in the expectation list equal the rehearsal md5s
    and ACLs: six replaced, five new, the legacy order action base with
    `authenticated` removed, and one untouched control function.
  - `soap_note_revisions.kind` is `text`, not null, default `'amendment'`,
    with the three-value check.
  - `authenticated` can execute `clair_reopen_encounter_chart` and
    `clair_list_chart_revisions`; `anon` and `service_role` cannot;
    `authenticated` cannot execute the private helpers or the legacy order
    action base.
  - No data changed: 0 revision rows; charts 77 `signed`, 9 `draft`, 1
    `autosaved`; 91 encounters `in_consultation`.
  - The SQL Editor does not write migration history. The row was recorded by
    hand as version `20261130013323` (`chart_reopen_and_completed_chart_lock`),
    with a note instead of the SQL text, and the repository file was renamed
    from the placeholder `20261130130000_…` to
    `20261130013323_chart_reopen_and_completed_chart_lock.sql`.
- 2026-11-30 12:05 KST: 승욱 ran the stage 4 file in the Supabase SQL Editor
  (sha256 `ff78ef28…05624`), while stage 2B and the revision viewer fix were
  live. The live client has not called the completion route since stage 1.
  Read before the apply: the md5s of the three functions equal the values in
  the restore script; EXECUTE was held by `authenticated` and `postgres` on
  the reader and by `postgres` only on the other two; no other function body
  named them. Readback after the apply:
  - `clair_complete_chart`, `clair_complete_chart_encounter_base` and
    `clair_get_chart_completion` do not exist; no function body in `public`
    or `private` names them.
  - `clair_sign_encounter_chart` and `clair_reopen_encounter_chart` exist.
    The encounter status check still lists all six values.
  - No data changed: charts 78 `signed`, 8 `draft`, 1 `autosaved` (the
    difference from the stage 2B readback is the chart completed in the
    Production check); 91 encounters `in_consultation`.
  - The migration row was recorded by hand as version `20261130030721`
    (`chart_completion_cleanup`), and the repository file was renamed from
    the placeholder `20261130140000_…` to that version.

## Verification

### Stage 1 (2026-11-30)

- `npx playwright test tests/encounter-multi-chart-server.spec.ts`: 14 passed,
  including six new tests for the `sign` operation.
- `tests/chart.spec.ts` and `tests/encounter-multi-chart-browser.spec.ts` on a
  fresh mock-auth dev server: 91 passed, 44 failed. The same two files on
  unchanged `main` (`df3f4420`): 89 passed, 46 failed. No test fails that
  passed on `main`; the 44 failing titles fail on `main` too.
- Browser check in mock-auth mode: `차트 작성 완료` completed only the active
  chart, showed the success toast, disabled the button, and sent no request to
  `/chart/completion`.
- `npm run security:secrets`, `npm run docs:check`, `npm run ux-copy:check`,
  `git diff --check`, `npm run lint`, `npx tsc --noEmit`, `npm run build`.
- The first rewrite of the chart completion test created a chart on the
  shared mock patient 콩이 and broke 23 later tests through shared mock state.
  The test was removed; the multi-chart browser spec covers completion and
  reload on a chart it creates.

- Storybook after the merge: `npx vitest run
  src/features/chart/chart-workspace.stories.tsx` gave 12 passed and 8 failed
  at both `df3f4420` and `9cda8c95`, with the same eight stories failing.

Release of stage 1:

- PR #1164, candidate `451844cb508ac9caa12bde9d2b467c0a6c78dd9b`, base
  `df3f4420`. Required Release Check passed on that head (run 46292677212,
  `pull_request`); CodeQL and GitBook passed; merge state `CLEAN`.
- Vercel reported the Preview as skipped (no deployment for the head). Merged
  without a Ready Preview under the approval recorded above.
- Squash merge `9cda8c9540b801241176b030280875a43fc1200d` on 2026-11-30 03:05
  KST with head protection.
- Production deployment `emr-app-shell-prototype-8sc4ueskz` (GitHub deployment
  8149192408) reported success for the merge commit; `/login` returned 200.
- Production check on `workspace-clair-cheongdam`, signed-in session: the
  in-progress chart `51cb75f2` of encounter `a5464e9a` showed `작성 중` and an
  enabled `차트 작성 완료`; one click completed it (toast, status `완료`,
  button disabled); the chart API returned `signed`; the state held after
  reload; the page sent no request to `/chart/completion`. That chart had no
  orders, so the unconfirmed-order notice was not exercised in Production.
- Rollback candidate: previous deployment `emr-app-shell-prototype-mgihaf63b`
  (`df3f4420`) or a revert of the merge.

### Stage 2A (2026-11-30)

- SQL contracts: `node scripts/test-chart-lifecycle-local.mjs` passed all
  nine `tests/sql/chart_lifecycle_*_contract.sql` files in the owned local
  database `chart_lifecycle_rehearsal` (progress, payment, cancel, home and
  staff, called visit, transition, restore, functions only, security). Each
  runs in a rolled-back transaction.
- Independent review of the migration by a second model: all replaced
  functions differ from hosted only by the intended change; its two findings
  (billing handoff entry after payment, conditional restore) were fixed.
- `npx playwright test` server specs for Home, reception cancel, consultation
  flow, multi-chart, profile today, calendar read, chart live queue, and
  reception update: 102 passed.
- Browser specs on a fresh mock-auth dev server: `tests/reception.spec.ts` 93
  passed and 31 failed, the same 31 titles as on `main` `df3f4420`;
  `tests/chart.spec.ts` with `tests/encounter-multi-chart-browser.spec.ts` 91
  passed and 44 failed, the same titles as stage 1.
- Browser check in mock-auth mode: completing the only chart of a visit with
  unconfirmed orders showed the notice, kept the orders, and moved the visit
  to the chart queue 완료 group.
- `npm run security:secrets`, `npm run docs:check`, `npm run ux-copy:check`,
  `git diff --check`, `npm run lint`, `npx tsc --noEmit`, `npm run build`.
- Known and left for the cleanup stage: `tests/sql/encounter_multi_chart_soap_contract.sql`
  and `tests/sql/set-parent-billing-authority.sql` call `clair_complete_chart`
  as an app role and now fail on the revoke.

Release of stage 2A:

- PR #1165, candidate `b6edc25a933208851f8cb24ffb549d70431d7ae1`, base
  `9cda8c95`. Required Release Check passed on that head (run 46297478503,
  `pull_request`); CodeQL and GitBook passed; merge state `CLEAN`. No Ready
  Preview (held); merged under the approval recorded above.
- Squash merge `20a9b7485fc45f5738a11f24c906a809fbb75ced` on 2026-11-30 03:54
  KST with head protection, after both hosted migrations were applied.
- Production deployment `emr-app-shell-prototype-ihfcex7pm` (GitHub deployment
  8149806336) reported success for the merge commit; `/login` returned 200.
- Production check on `workspace-clair-cheongdam`, signed-in session:
  - Chart queue of 2026-11-29: the visit completed in the stage 1 check
    (`a5464e9a`) is in the 완료 group; the other visit stays under 진행중.
  - Home `원내 / 진료 대기 / 진료 중`: 0 / 0 / 0 with no visit today. Before
    the app deploy the same screen showed 3 / 0 / 3 from earlier days' visits.
  - `대기로 변경` on visit `33fb3228`, which has three confirmed orders: refused
    with `확정된 오더가 있어 대기로 변경할 수 없습니다.`; encounter and queue
    entry unchanged. The dialog's inline alert still showed the generic retry
    text; stage 2B corrects it.
  - Not exercised in Production at this stage: payment (it is part of the
    stage 2B check) and the reception badge. Finished walk-in visits are not
    listed on the reception day view, as before this work.
- Rollback candidate: previous deployment `emr-app-shell-prototype-8sc4ueskz`
  (`9cda8c95`), or a revert of the merge followed by
  `supabase/snippets/chart-pr-043_stage2a_restore.sql`.

### Stage 2B (2026-11-30)

- SQL contracts: `node scripts/test-chart-lifecycle-local.mjs` passed all 17
  files in the owned local database `chart_lifecycle_rehearsal`: the nine from
  stage 2A and eight for stage 2B (reopen, reopen guards, late edit, late edit
  change, billing, fulfillment, security, restore). Rerun after the file
  rename with the same result.
- Independent review by a second model: no critical finding. Five fixes
  followed: refresh the billing summary after reopen and completion, reopen
  only for called visits, no retry after a `대기로 변경` refusal, `상세 오더`
  disabled on a completed chart, and the fallback name `이름 미확인`.
- Server specs (thirteen files: multi-chart, SOAP, diagnosis, order draft,
  order action, order revision attempt, consultation flow, Home, reception
  cancel, profile today, calendar read, chart live queue, reception update):
  194 passed on a fresh mock-auth dev server.
- Browser specs on a fresh mock-auth dev server, `tests/chart.spec.ts` with
  `tests/encounter-multi-chart-browser.spec.ts`: 90 passed, 45 failed. 44 of
  the failing titles are the stage 2A failures. The 45th was `chart shows
  dispensing and treatment cancellation only to the veterinarian (user-tech)`.
  Cause: the test pressed Escape and opened the next row's menu at once, and
  a strict locator then saw two menus while the first one played its exit
  animation. It failed 3 of 4 times in that state with or without the new
  revisions request, and the menu itself closes correctly. The test now waits
  for the menu to close and passed 12 of 12 runs in the same state.
- An earlier run of the same two files had three failures from this change:
  two came from a client that rendered a revisions response of another shape
  (fixed: the client refuses such a body), one from a wrong read-only
  assertion in the new test.
- Browser check in mock-auth mode: completing a chart with three unconfirmed
  orders showed the notice; the completed chart had a read-only editor and
  disabled `Order 추가`, `상세 오더`, and `전체 수납 청구`; the reopen dialog
  kept `되돌리기` disabled without a reason; after the reopen the chart was
  `작성 중` with its actions enabled and `수정 이력 1`; the history dialog
  showed the time, the person, `되돌리기`, the reason, and the earlier SOAP
  content.
- `npm run security:secrets`, `npm run docs:check`, `npm run ux-copy:check`,
  `git diff --check`, `npm run lint`, `npx tsc --noEmit`, `npm run build`.

Release of stage 2B:

- PR #1166, candidate `329bbfb1ae3bec1c5589c044a46889f82e75c09e`, base
  `20a9b748`. Required Release Check passed on that head (run 46337135968,
  `pull_request`); CodeQL and GitBook passed; merge state `CLEAN`. No Ready
  Preview (held); merged under the approval recorded above.
- Squash merge `f080ac1efe194ca4881e39053cedd227c0db9d1f` on 2026-11-30 10:54
  KST with head protection, after the hosted migration was applied.
- Production deployment `emr-app-shell-prototype-m1lyfmek7` (GitHub deployment
  8155040624) reported success for the merge commit; `/login` returned 200.
- Production check on `workspace-clair-cheongdam`, signed-in session:
  - Reopen, visit `a5464e9a`, completed chart `51cb75f2`: the page offered
    `진행중으로 되돌리기`; `되돌리기` stayed disabled without a reason; with a
    reason the chart became `autosaved`, the page showed `작성 중` and
    `수정 이력 1`, and the revisions read returned one `reopen` revision with
    the reason and a `signed` snapshot. The chart was completed again.
  - Billing and payment, visit `33fb3228`, in-progress chart `6b1eb9ee` with
    three confirmed orders: `전체 수납 청구` with the unfinished-work
    acknowledgement created invoice `INV-261130-664370B8` (20,000원). The
    invoice was claimed, moved to `수납 진행`, and completed with `수납 완료`.
    Database after payment: invoice `paid`, payment `approved`, orders
    `billed`, encounter `in_consultation`, chart `draft`, consultation entry
    `in_progress`. Payment did not close the visit (stage 2A rule).
  - Writing after payment and the late-edit rule: one character was typed
    into the SOAP editor and removed again. Both saves succeeded. The first
    save kept one `late_edit` revision (snapshot `draft`); the second kept
    none.
  - Completion and lock: after `차트 작성 완료` the page showed `완료`, a
    read-only editor, and disabled `Order 추가`, `상세 오더`, `전체 수납 청구`
    and row checkboxes. `PATCH /chart/soap-notes` with the stored document
    returned 409 `signed_chart_read_only` and the chart was unchanged. The
    consultation entry became `done` with `chart_completed_at` set; the
    encounter stayed `in_consultation`.
  - Not exercised in Production: the unconfirmed-order notice (these visits
    have no unconfirmed order), a reopen by a user who is not an
    administrator, and order refusals through the page (the controls are
    disabled). The notice was exercised later the same day; see the follow-up
    checks below.
  - Data left by the check: one `reopen` revision on chart `51cb75f2`, one
    `late_edit` revision on chart `6b1eb9ee`, the paid invoice, and chart
    `6b1eb9ee` completed with an empty SOAP document.
- Defects found by the Production check and fixed in the follow-up PR:
  - `수정 이력` showed `기록된 내용이 없습니다.` for a chart whose text is free
    text in the block document. The dialog read only the four S/O/A/P
    projection fields; the snapshot held the whole document. The dialog now
    reads the stored document: every scope, free text as `자유 서술`, and each
    S/O/A/P section. The mock snapshot now has the stored row's shape.
  - `수정 이력` did not appear after a late-edit save or after completion
    until the page was reloaded. The revisions are now read again when the
    chart changes between in progress and completed, and after a save on a
    later day than the creation day until that day's revision is loaded.
  - Checks for the fix: `tests/chart-soap-document.spec.ts` 14 passed (two
    new cases); `tests/encounter-multi-chart-browser.spec.ts` on a warm
    mock-auth dev server: the reopen flow passed with new assertions that the
    dialog shows the earlier free text, and the other five failing titles
    fail on `main` too; in mock-auth mode a save on a chart from an earlier
    day triggered one more revisions read per save (the mock keeps no
    late-edit revision, so the count never settles there).
- Rollback candidate: previous deployment `emr-app-shell-prototype-ihfcex7pm`
  (`20a9b748`), or a revert of the merge followed by
  `supabase/snippets/chart-pr-043_stage2b_restore.sql`.

Release of the revision viewer fix:

- PR #1167, candidate `68b706600d988e73be23c58cf12f3af9fa00f7a6`, base
  `f080ac1e`. Required Release Check passed on that head (run 46340509678,
  `pull_request`); merge state `CLEAN`. No Ready Preview (held).
- The full run of `tests/chart.spec.ts` with
  `tests/encounter-multi-chart-browser.spec.ts` on the fix branch gave 91
  passed and 44 failed, the same 44 titles as stage 2A.
- Squash merge `a612163d00311e0dc05c6a3f571582d5edf38f01` on 2026-11-30 11:41
  KST with head protection.
- Production deployment `emr-app-shell-prototype-5345xippr` (GitHub deployment
  8155680160) reported success for the merge commit; `/login` returned 200.
- Production recheck, read-only: on chart `51cb75f2`, `수정 이력 1` showed the
  reopen revision with `자유 서술` and the two lines the chart held before the
  reopen. On chart `6b1eb9ee`, the button was present on load and the
  late-edit revision showed no content, which is correct: the chart was empty
  before that edit.
- Not exercised in Production: the refresh after a late-edit save without a
  reload. The only in-progress charts from earlier days are two curated demo
  charts, and the check did not edit them. The parts were seen separately: the
  client's extra read in mock-auth mode, and the hosted late-edit revision in
  the stage 2B check.

### Stage 4 (2026-11-30)

Removed: the `/chart/completion` route, `server-chart-completion*.ts` (its mock
store was the last TypeScript writer of `ready_for_billing`), its server spec,
and the dead `chart/completion` stubs in the browser specs and the order-save
fixture. `supabase/migrations/20261130030721_chart_completion_cleanup.sql`
drops `clair_complete_chart`, `clair_complete_chart_encounter_base`, and
`clair_get_chart_completion`; restore script
`supabase/snippets/chart-pr-043_stage4_restore.sql`. The status check keeps the
retired values. The hosted apply is recorded under Remote State.

- Reference check on `chart_lifecycle_rehearsal` with stages 2A and 2B applied
  (rolled back): only the three functions name each other in `pg_proc.prosrc`;
  no `pg_depend` row or trigger refers to them. Their definitions equal the
  hosted copies captured before stage 2A. No app code calls them.
- `node scripts/test-chart-lifecycle-local.mjs`: 18 of 18 contracts passed,
  including the new `chart_lifecycle_4_cleanup_contract` (functions gone,
  nothing names them, retired status values accepted, a chart completes
  without them, the restore script brings back the stage 2A md5s and the hosted grants read
  on 2026-11-30).
  The 2A restore contract now runs the stage 4 restore first. Five 2A/2B
  contracts read the encounter's completion fields through a temporary
  function instead of `clair_get_chart_completion`; two drop the stage 2A
  "closed to app roles" check of `clair_complete_chart`.
- `node scripts/test-encounter-multi-chart-local.mjs`, now aimed at the
  rehearsal database with the CHART-PR-043 migrations: soap, security,
  author, diagnosis, history passed. `actual` and `order` fail on missing
  clinical-master functions in the rehearsal database (the same with and
  without this change). The 2026-09 migration contract is not run there.
  The soap contract now asserts the new model (one chart completes alone; a
  completed chart refuses edits with or without a reason until it is
  reopened; completing every chart leaves the visit `in_consultation`; a new
  chart reopens the projection; no billing handoff entry).
- Not run: `tests/sql/set-parent-billing-authority.sql` (rewritten: billing
  request before chart completion, final encounter `in_consultation`; the
  rehearsal database lacks its fixed-price set) and the demo replay engine end
  to end (the rehearsal database cannot save orders).
- No-server specs (12 tests): 10 passed in
  `set-parent-billing-authority-migration`, `cheongdam-demo-history-removal`
  and `cheongdam-chart-replay-visit-purpose`. Both tests of
  `live-audit-mutation-emission` fail before the changed lines, on code this
  stage does not touch: the walk-in input lacks `assignedStaffUserIds`, and
  the roles route has no audit gateway (also at `109c8766`).
- `npx tsc --noEmit`, `npm run lint`, `npm run ux-copy:check`,
  `npm run docs:check`, `npm run security:secrets`, `git diff --check`.
- Rerun by the orchestrator after the rebase onto `main` (`a612163d`): the
  lifecycle contracts passed 18 of 18; the multi-chart contracts author,
  diagnosis, history, security and soap passed; the gates above passed.
- Browser specs on a fresh mock-auth dev server: `tests/chart.spec.ts` with
  `tests/encounter-multi-chart-browser.spec.ts` gave 91 passed and 44 failed,
  the same 44 titles as stage 2A (run on stage 2B plus this change, before the
  rebase). `tests/cheongdam-seed-workflow-replacement.spec.ts` with
  `tests/ui-demo-api-wiring-e2e.spec.ts` gave 5 passed and 6 failed, the same
  six titles as on `main`.
- Hosted read on 2026-11-30 (read-only): the md5s of the three functions equal
  the values in the restore script; EXECUTE is held by `authenticated` and
  `postgres` on the reader and by `postgres` only on the other two; no other
  function body names them; no demo replay function exists.

Release of stage 4:

- PR #1168, candidate `f35d9220a98d08d994fb3f1fa32d6ff16da4d8a1`, base
  `a612163d`. Required Release Check passed on that head (run 46345166450,
  `pull_request`); merge state `CLEAN`. No Ready Preview (held).
- Squash merge `d2fbb3bd3bb352829cd4f5184727049839e8223d` on 2026-11-30 12:15
  KST with head protection, after the hosted migration was applied.
- Production deployment `emr-app-shell-prototype-gcmww8div` (GitHub deployment
  8156136555) reported success for the merge commit; `/login` returned 200.
- Production smoke on `workspace-clair-cheongdam`, signed-in session,
  read-only: the chart page of visit `a5464e9a` showed `완료`, `수정 이력 1`
  and `진행중으로 되돌리기` with no error; `GET /chart/completion` returned
  404; the charts, revisions and live-queue reads returned 200; Home rendered
  its counts and work list.
- Rollback candidate: previous deployment `emr-app-shell-prototype-5345xippr`
  (`a612163d`), or a revert of the merge followed by
  `supabase/snippets/chart-pr-043_stage4_restore.sql`.

### Reception follow-ups and later Production checks (2026-11-30)

Two reception changes followed the release. Their full records are in the PRs.

- PR #1170 removed the reception `수납대기` group (see Decisions After
  Release). Squash merge `690baaef0767d9cfe2994d064105e1fc1c4940df`,
  Production deployment `emr-app-shell-prototype-qpifs6cdh`.
- PR #1171 fixed a defect 승욱 reported from Production: a visit registered on
  the reception screen stayed in the `접수` group on that browser after the
  veterinarian called it. The reception store kept the check-in as a `session`
  row and skipped the server's row for the same encounter (code from June
  2026, not a regression of this work). A queue or calendar read that returns
  the encounter now replaces the session row. Squash merge
  `7e92a9c388f15c9eb51024b1aa87fcb93a907147`, Production deployment
  `emr-app-shell-prototype-ja03c18pa`. The walk-in flow was checked in
  Production with the refresh button.

Production checks made afterwards on `workspace-clair-cheongdam`, signed-in
session, synthetic patient 콩이, deployment `emr-app-shell-prototype-ja03c18pa`:

- Reception list, 60 second refresh: a walk-in was registered on the reception
  screen and called through `PATCH /chart/consultation-flow`. With the tab
  visible and no button pressed, the visit left the `접수` group within 30
  seconds.
- Unconfirmed-order notice: one catalog order was added to the in-progress
  chart of that visit and saved as `미확정`, then `차트 작성 완료` was pressed.
  The dialog showed `미확정 오더 1건이 남아 있습니다`, `차트를 완료해도 미확정
  오더는 그대로 남습니다.`, and the buttons `계속 작성` and `차트 작성 완료`.
  After `계속 작성` the chart was still `작성 중` (`draft`). The chart was not
  completed.
- Reception list, appointment path: an appointment was created with `예약하기`
  and checked in with `접수하기` and its confirmation, then the visit was
  called. Before a read the list still showed `접수 1`; after the reception
  refresh button it showed `전체 0`, `접수 0`, `예약 0`.
- Clean-up: the check order was removed with the order table's `삭제` (the row
  is `cancelled` with reason `draft_candidate_removed`), and both visits were
  returned to waiting and cancelled.
- Data left by the reception checks of this day (hosted read): four cancelled
  visits of 콩이 (`4aaa0538`, `3b449e6a`, `f776f547`, `f52b3cdc`); one vital
  row (12 kg, 32 ℃) on each of the first three; one draft chart without SOAP
  text on each of the last three; the cancelled order row on `f776f547`; and
  appointment `bd6420f9` in `checked_in`, which the calendar shows as a block
  with a `취소` label.
- Still not exercised in Production:
  - A reopen by a user who is not an administrator. It needs a sign-in with
    another account, which the check does not do. The database rule is covered
    by the stage 2B SQL contracts, whose definitions equal the hosted ones.
  - The `수정 이력` refresh after a late-edit save without a reload. It needs
    an in-progress chart from an earlier day with no `late_edit` or `reopen`
    revision of the current day. A chart reopened for the check must therefore
    be reopened the day before. The only charts in that state today are the
    two curated demo charts.

## Decisions After Release

- 2026-11-30: 승욱 kept the three items of draft section 10 as implemented
  (his words: "그대로 둬"): the `수정 이력` button with a count next to the
  진료의 chip, the Home `원내` count over today's visits, and the reception
  `완료` badge for a visit whose charts are all completed.
- 2026-11-30: 승욱 decided that the reception screen has no `수납대기` group
  (his words: "수납 대기는 수납 화면에서 보여주면 되는 거 아냐?", then "없애").
  The group lost its source when `진료 종료` was removed, and the billing
  queue already lists payment-waiting 수납 건 as `수납대기`, `미납` and `완료`.
  The group and its code in the reception side panel are removed. The
  reception queue readers still return billing-type queue rows; no screen
  lists them.

## Open Items

None.

## Unrelated Findings (not changed here)

- `clair_update_reception_encounter` does not compare the given actor with
  the signed-in user. Hosted grants are `postgres` and `authenticated`.
- `clair_restore_reception_encounter` has no permission check and no actor
  check; the membership check still applies.
- `public.staff_current_work_status_snapshot` calls
  `private.clair_schedule_v2_can_read_profile`, which `authenticated` cannot
  execute on hosted, so the staff status RPC is unreachable for app users.
- `GET /chart/completion` passes no database permission adapter, which is the
  likely cause of the Production 403.
- `public.clair_save_chart_order_draft_phase2_base` still sets a `waiting`
  encounter to `ordered`. Hosted read on 2026-11-30: it and every function
  between it and the app entry points are executable by `postgres` only, and
  the three entry points `authenticated` can run refuse an encounter that is
  not `in_consultation` or `ordered` (`stale_status`). Left unchanged.
- Cancelling a visit that was made from an appointment leaves the appointment
  `checked_in`; `clair_cancel_reception_encounter` does not touch it. The
  calendar keeps the block with a `취소` label, while the cancel dialog says
  the visit leaves the calendar. The reception routes create, check in and
  restore an appointment; none cancels one. Seen in the 2026-11-30 follow-up
  check.
