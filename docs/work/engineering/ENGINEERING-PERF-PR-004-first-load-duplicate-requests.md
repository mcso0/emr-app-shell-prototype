---
id: "ENGINEERING-PERF-PR-004"
status: "human_review"
area: "engineering"
priority: "P1"
target_pr: "User request / speed work; branch `claude/project-thread-gifxbr`"
source_docs:
  - "docs/agent-start-here.md"
  - "docs/engineering/current-status.md"
  - "docs/_meta/coding-discipline.md"
dependencies: []
updated: "2026-12-22"
---

# Duplicate Requests On First Load

## Goal

Load each screen once when the app opens or is refreshed, without weakening the
separation between users on a shared browser.

## Cause

- `useAuthClient` kept the Supabase session per component. The shell mounted as
  `anonymous`, then mounted again once its own `getUser()` answered.
- The shared read actor also resolved after the workspace frame mounted, which
  mounted the frame a second time.

## Scope

- One verified session per page in `supabase-session-store.ts`. A different
  user, or a sign-out in any tab, clears it and unmounts the workspace at once.
- `AuthGate` ties workspace access to the user it was checked for, checks a known
  user again in the background on entry, and reuses a successful workspace check
  for 30 seconds when only the query string changes.
- The billing panel and document join one queue read that is already running.
- Live notification delivery mounts once instead of twice.

## Out Of Scope

- Token refresh after a long idle.
- The second `/api/workspaces` read, which loads the hospital name and logo.
- Lab and imaging queue reads, changed by separate work.

## Findings

Local production build in Supabase auth mode, fake auth server and synthetic
empty answers, 260 ms auth and 360 ms API delay, median of three loads.

| Screen | User checks | API requests | Last answer |
| --- | --- | --- | --- |
| home | 6 to 1 | 13 to 8 | 3975 to 2856 ms |
| reception | 4 to 1 | 17 to 9 | 3354 to 2966 ms |
| treatment | 11 to 1 | 16 to 10 | 5151 to 2792 ms |
| lab | 9 to 1 | 17 to 9 | 4343 to 2843 ms |
| imaging | 9 to 1 | 19 to 10 | 4667 to 2896 ms |
| dispensing | 9 to 1 | 16 to 10 | 4749 to 3055 ms |
| billing | 6 to 1 | 15 to 8 | 3531 to 2922 ms |
| customer | 4 to 1 | 13 to 8 | 3040 to 3022 ms |

The reception body fails to render with the synthetic answers on both builds, so
its row covers only the requests sent up to that point.

Behavior change: signing out, or signing in as someone else, in one tab now
reaches the other open tabs immediately. Before, those tabs kept showing the
previous user's screen.

## Verification

- `npx tsc --noEmit` and ESLint on the changed files: passed.
- `tests/supabase-session-store.test.ts`: 10 passed. The rest of that config has
  13 failures in `queue-read-refresh.test.ts`, the same 13 as on `main`.
- Browser, Supabase auth mode, fake auth server: sign out then sign in as another
  user, another tab changing user, a new user without workspace access, another
  tab signing out, and entry without a session. The previous user's workspace
  was removed in each case.
- Leaving billing during a slow queue read and returning sends a new read.
- 223 existing browser tests side by side with `main` (`df4c418`), mock auth: 62
  failed on `main`, 63 on this change. The one difference, tab switch history in
  `workspace-tab-switch-browser.spec.ts`, is unstable on both: repeated 12 times
  it failed twice on `main` and once here.
- Two independent reviews (session safety, screen regressions) found no blocker.
  Their five smaller findings are fixed.
- Not checked: a real Supabase project, or production.

## Release

- No database, permission or RLS change. Production deploy needs owner approval.
- Rollback: revert the PR.
