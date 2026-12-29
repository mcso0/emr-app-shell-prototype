---
id: "RECEPTION-PR-021"
type: "Work Item"
title: "Reception calendar toolbar, lane header, and card redesign"
description: "Keep the reception day calendar readable from 1920px down to laptop widths by reordering the toolbar, simplifying the veterinarian lane header, and restructuring schedule cards."
status: "in_progress"
area: "reception"
priority: "P1"
tags:
  - "reception"
  - "calendar"
  - "responsive"
source_docs:
  - "docs/product/features/reception-appointment-spec.md"
dependencies:
  - "RECEPTION-QA-PR-010"
updated: "2026-12-29"
---

# Reception Calendar Toolbar, Lane Header, And Card Redesign

## Goal

Front-desk staff read the day calendar at 1920x1080 and it stays usable down to
laptop widths: the date is never clipped, the veterinarian lane header reads as
finished, and each card shows the same information in the same place.

## Scope

Delivered as three pull requests in this order.

1. Toolbar and lane header (merged in #1329)
   - Left: previous/next day, date, `오늘`, business hours. Right: veterinarian
     filter, divider, `환자/보호자 등록`, `접수/예약 생성`, `더보기`.
   - The toolbar measures its own width. At 1010px the registration button
     becomes an icon, at 850px the `업무시간` label and the `접수/예약` prefix
     drop, at 680px the year and business hours drop, at 580px the veterinarian
     button shows only the selected count.
   - Lane header: solid veterinarian colour with a lighter line, white text, no
     avatar border, and `상태·N건` on the right. `N건` counts the lane's visits
     for the day except no-show and cancelled ones. Lane actions replace the
     summary on hover or focus.
   - Fixes: calendar text follows the app font, the veterinarian menu groups by
     the day's roster status instead of the first four names, and the two Excel
     menu items that did nothing are hidden.
2. Schedule cards
   - One fixed layout: type badge (`예약` filled, `외래` outlined), patient and
     guardian, start time and status on the right, purpose on the second line.
     A confirmed reservation shows only its time. A 15-minute card keeps the
     first line.
   - A finished visit is mixed halfway to grey; a no-show or cancelled visit is
     grey with the patient name struck through. A past visit that is not
     finished stays vivid.
   - Narrow cards (inner width 190px, 104px, 72px) shorten the type to one
     letter, then move the status and the time down a line, and keep the
     guardian.
   - Fix: a card keeps its lane header colour when another veterinarian is
     hidden.
3. Narrow screens and empty slots: 170px minimum lane, sticky time axis, and
   clearer create affordances with the reason a slot is unavailable.

## Out Of Scope

- API, database, RLS, permission, or role-policy changes.
- Excel export or import. It needs its own product decision.
- Drag to reschedule and a week view.

## Done When

- At 1920x1080, 1440x900, and 1280x800 the toolbar shows the full date with no
  clipped or overlapping control, and at a 718px toolbar every control is still
  reachable.
- The lane header shows the day's status and visit count, and its actions stay
  reachable by mouse, keyboard, and touch.
- The veterinarian menu separates off-duty veterinarians when the day's status
  is known and shows one plain list when it is not.
- Every card shows type, patient and guardian, start time, status, and purpose
  in the same place, and finished or no-show cards read as lighter than active
  ones.
- Related stories, focused Playwright coverage, lint, and typecheck pass for
  each pull request.
