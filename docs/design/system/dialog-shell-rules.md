---
status: "active"
updated: "2026-12-18"
linear_issue: "DEN-205"
linear_project: "CLAiR EMR UI/UX Consistency & Affordance Hardening"
source_docs:
  - "docs/design/system/DESIGN.md"
  - "docs/design/system/component-ownership-rules.md"
  - "docs/design/system/ui-refactor-dod.md"
  - "docs/design/qa/product-mvp-uiux-a-grade-acceptance-matrix.md"
---

# Dialog Shell Rules

`EmrDialogShell` is the shared EMR shell for product dialogs that need a
consistent header, body, footer, close affordance, action order, and width. It
builds on `src/components/ui/dialog.tsx` and keeps workflow state, form fields,
mutation logic, and product-specific copy at the feature call site.

Component path:

- `src/components/emr/dialog-shell.tsx`

Import:

```tsx
import { EmrDialogShell } from "@/components/emr/dialog-shell";
```

## Choose By Content Amount

Pick the size by how much the dialog holds, not by the screen it opens from.
The same rule applies to 조제·처치, 임상, 영상, 차트, 접수 and 수납. Judge at
1920×1080.

| Step | When | Variant | Width | Layout |
|---|---|---|---:|---|
| 1 Title only | The title alone tells what will happen | `confirm` (S) | `420px` | title and buttons; no body box, no divider above the buttons |
| 2 Title + note | One or two lines explain the scope or whether it can be undone | `confirm` (S) | `420px` | title, note (max two lines), buttons right under the note |
| 3 Title + note + content | The decision needs a table, cards, a pick list or a short input such as a reason | `form` (M) | `560px` | header / scrolling body / footer, split by dividers |
| 3 wide | A table of five or more columns or a two-column form | `wide-form` (L) | `720px` | same as M |
| 4 A lot of information | Search + list + detail, several sections to edit, reading a document | side panel (`Sheet`, 440 or 760) or an in-screen work area | - | keep the screen behind visible |
| 4 exception | Work that must stay in a dialog, such as the instruction document view | `workspace` (XL) | up to `1200px` | fixed 85% of the screen height, body scrolls |

Rules:

- A `confirm` dialog without children draws no body box. Do not pass an empty
  fragment to force one.
- `EmrConfirmDialogContent` follows the same rule: without children it is S,
  with children it becomes the M layout (560px, dividers, scrolling body).
- Do not add width overrides (`sm:max-w-[...]`). If none of the sizes fit, the
  content probably belongs to the next step.
- Buttons: 32px (`default` size), right aligned, cancel (`outline`) before the
  main action. Use `destructive` for delete, cancel and other hard-to-undo
  actions.
- `fadeBodyEnd` fades the end of a scrolling body while more content is below,
  as in the order change dialog. It does not combine with `bodyClassName`.
- Title: 16/24 semibold, a question for confirmations. Note: 13/20 tertiary.

## Variants

| Variant | Width | Use for | Body behavior | Footer behavior |
|---|---:|---|---|---|
| `confirm` | `420px` | steps 1–2: short confirmation, state-changing CTA | no body box without children; a short body when children exist | no divider; secondary before primary |
| `form` | `560px` | step 3: table, cards, pick list or short input | max viewport height with scrollable body | divider footer inside dialog grid |
| `wide-form` | `720px` | step 3 wide: 5+ column table, two-column form | max viewport height with scrollable body | divider footer inside dialog grid |
| `workspace` | `min(1200px, 100vw - 4rem)` | step 4 exception only | 85vh fixed height, scrollable body | divider footer inside dialog grid |
| `registration-form` | `440px` | CDS V2 patient/guardian registration step forms | fixed design height with scrollable body fallback | 64px shell footer, cancel left and step action right |
| `registration-confirm` | `440px` | CDS V2 patient/guardian registration review step | fixed compact design height with scrollable body fallback | 64px shell footer, cancel left and register action right |

Do not create local dialog widths unless the workflow needs a documented
exception. Prefer variant selection before adding `className` overrides.

## Structure

Every EMR dialog should expose:

- visible or screen-reader title through `DialogTitle`
- optional description when the decision or form consequence is not obvious
- compact `16px / 24px / 600` title typography through `emr-text-dialog-title`
- absolute close icon with a Korean `aria-label`, placed `10px` from the top and right of the dialog surface
- body content owned by the feature
- footer actions in the order `secondaryAction`, then `primaryAction`
- optional `footerMeta` for low-priority state, count, or mock/live boundary copy

## Action Order

Use this default order:

1. Dismiss/cancel/secondary action on the left side of the action group.
2. Confirm/save/primary action on the right side of the action group.
3. Destructive primary actions still stay on the right, but use the destructive
   button variant and explicit copy.

Do not reverse the order per screen unless there is a documented accessibility
or workflow reason.

## Compatibility Plan

`EmrConfirmDialogContent` remains valid for existing simple confirmations. New
confirm dialogs should use `EmrDialogShell` when the issue also needs the
variant contract, footer metadata, or a migration path toward form/wide-form
shells.

Recommended migration order:

1. Keep existing `EmrConfirmDialogContent` call sites stable until the
   screen-level issue is ready for visual QA.
2. Use `EmrDialogShell variant="confirm"` for new confirmation work.
3. Migrate chart completion and billing financial CTA dialogs during their
   scoped issues, with before/after screenshots.
4. Migrate reception/profile wide forms only inside their screen-level issues,
   preserving route state, test IDs, scroll containment, and keyboard behavior.

## Out Of Scope

DEN-205 does not migrate every dialog call site, change Base UI/shadcn
internals, alter server validation, or change mutation policy. It also does not
enter live Supabase, payment, email, provider, or production deployment scope.

## Verification

For foundation changes:

- `npm run lint -- --ignore-pattern '.worktrees/**'`
- `npx tsc --noEmit`
- `npm run docs:check`
- `npx playwright test tests/design-tokens.spec.ts --grep "shared EMR component source uses semantic color tokens"`

For screen adoption:

- run the focused Playwright spec for the touched workflow
- capture a desktop screenshot of the opened dialog
- check keyboard focus, close behavior, scroll containment, and text clipping
