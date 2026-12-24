---
name: verify
description: Run CLAiR EMR and prove a changed workflow works, including interrupted saves, repeated clicks, failures and reopened work. Use after changing app behavior and before committing it, or when asked to verify, QA or try to break a flow.
---

# Verify A Workflow

Run the app, do the work a hospital user would do, then try to break it. Reading code, a passing build or an HTTP 200 is not verification.

Skip this for docs, copy or type-only changes. Use `break-ui` for worst-case names, counts and empty data; this skill covers order of work, state changes and recovery.

## 1. Pick The Environment

Say which one you used in the report.

| Change | Environment | Proves |
| --- | --- | --- |
| Screen, navigation, form or client state | Mock mode | UI behavior only |
| Save, reload, permission, RLS or RPC | Local Supabase with synthetic data | Persistence and access rules |

- Mock mode never proves that data was saved or that access is enforced.
- For local Supabase, follow the commands in [DEN-458](../../../docs/work/demo-data/DEN-458-local-supabase-replay-hardening.md). `db reset --local` erases the local database: ask before running it on a stack you did not start.
- `.env.local` can point to a hosted project. Never write test data there. If the change needs a hosted check, stop and use `release-deployment-ops`.
- Use synthetic patients and guardians only.

## 2. Start The App

Use a free port, so you never test another worktree's server:

```bash
NEXT_PUBLIC_AUTH_MODE=mock npx next dev -H 127.0.0.1 -p 3117
```

Check the screens before testing the change:

```bash
PLAYWRIGHT_BASE_URL=http://127.0.0.1:3117 npm run test:smoke
```

`PLAYWRIGHT_BASE_URL` also sets where the mock session is stored, so it must match the server's host and port. For a hand-driven browser, sign in at `/login` with a demo account from `src/features/auth/mock-session.ts`. Screen URLs are listed in `tests/smoke/mock-screens.spec.ts`.

In mock mode, 401 responses and the "서버 … 불러오지 못했습니다" banners on the reception screen are expected. They are not failures of the change.

## 3. Do The Work Once

Write one line first: who does what, and what must be true afterwards. Then complete the flow and check every place that shows the result: the row, the status, the counts, the related queue, and the next available action.

## 4. Try To Break It

Run each row that applies. Name the rows you skipped and why.

| Try | Must hold |
| --- | --- |
| Click the save or complete button twice, fast | One record, one request |
| Leave during a save: back, another tab, another patient (open Home first, so back stays in the app) | Saved, or the user is warned; never lost silently |
| Cancel or press Escape with unsaved input | The user is warned before input is lost, or the owning doc says it may be dropped |
| Make the request fail, then retry | Clear error, input kept, retry works once |
| Delay the response, then open another patient | The late response does not change the new screen |
| Complete, undo, then re-request | Status, history, counts and actions agree at each step |
| Change the same record in a second window | The conflict is shown; no silent overwrite |
| Reload and reopen (local Supabase) | The same state returns |
| Repeat as a role without permission (local Supabase) | The server refuses, not only the hidden button |

Slow down or fail requests in the browser with Playwright `page.route`, not by editing app code.

## 5. Judge And Fix

- Capture a screenshot of the final state and of every failure, and look at it. Keep them outside the repository.
- If a check fails, run the same steps on `origin/main` before calling it old or unstable.
- Fix failures the change caused, then repeat the failed row and step 3. Report unrelated failures without fixing them.
- If a break could return, add a focused test beside the existing ones in `tests/`.
- Stop only the server you started.

## 6. Report

Reply in Korean, result first:

- 환경: mock 또는 로컬 Supabase, 커밋
- 해 본 것: 동작 → 기대 → 실제 결과 (통과 / 실패 / 못 해봄)
- 증거: 실행한 명령과 결과, 스크린샷
- 남은 것: 확인하지 못한 동작과 이유

Write 통과 only for something you ran and saw. A local pass is not a Production check.
