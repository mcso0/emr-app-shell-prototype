---
id: "NOTIFICATION-PR-030"
status: "in_progress"
area: "notifications"
priority: "P1"
target_pr: "Notification toast and center redesign (dispensing edit requests #5, #6, #40-6)"
source_docs:
  - "docs/product/features/notifications/global-notification-center-v0-event-policy.md"
  - "docs/work/notifications/NOTIFICATION-PR-009-toast-stack-status-variants.md"
dependencies: ["NOTIFICATION-PR-029"]
updated: "2026-12-16"
---

# Notification Toast And Center Redesign

## Scope

Owner requests collected 2026-12-16 (dispensing/treatment screen review, items
#5, #6, #40-6). UI changes ship with the PR. The migration is a file only:
applying it to the shared Supabase project needs separate owner approval.

## Decisions (owner, 2026-12-16)

- Toast stack sits bottom-left over the module list panel (rail padding +
  rail + gap from `SHELL_LAYOUT`, width = module side panel width), so it does
  not cover the working document table.
- Toast: work type · time, title, order name, at most one action, close icon.
  The source action is hidden while the user already views that document
  (`isViewingNotificationSource`: same path and identity query params).
- Drawer: internal storage notice removed; header counts are screen-reader only.
  Tab counts come from server totals. 중요 = unread badge notifications, so it
  always equals the bell badge. 전체 has no count (bounded snapshot).
  Read/archive are icon buttons shown on row hover or focus.
- Fallback copy no longer exposes internal terms (mock fixture, source entity).

## Migration (applied 2026-12-16 with owner approval)

`supabase/migrations/20261216100000_notification_self_and_importance.sql`:
no notification to the actor of the change; completion/unassignment are not
important and not badge-counted; overall instruction title says 추가/변경/삭제
by revision history, preview is the order name, action is "지시서 보기".
Anchors were checked against a local Postgres with stub tables. Applied to the
shared Supabase project on 2026-12-16 after owner approval (history row
20261216100000; 20261216090000 was already used by the dispensing sets
migration, so this file was renumbered). Rollback reverses the same text
patches and deletes the history row.

## Verification

- Storybook: `src/features/notifications` 19 stories pass.
- Playwright: app-shell global notification tests (8), notification-toast,
  surfaces, shell state, poll sharing, bounded (local SQL test skipped).
