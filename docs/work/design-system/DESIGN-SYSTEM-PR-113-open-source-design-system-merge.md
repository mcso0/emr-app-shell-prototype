---
id: DESIGN-SYSTEM-PR-113
status: done
area: design-system
priority: P1
target_pr: several small PRs to main; 승욱 gave conditional approval for this task on 2026-12-01
created: 2026-12-02
source_docs:
  - docs/design/system/DESIGN.md
  - docs/engineering/operations/release-environment-policy.md
dependencies: []
---

# Merge Onto The Open Source Design System

## Goal

CLAiR EMR becomes a real consumer of 승욱's open source clinical design system,
named Rounds UI on 2026-12-02 (working title before: "진료 업무 UI"). It uses that system's tokens and the components
that both systems have. The open source repository is local and has no remote.

## Authorization

승욱, 2026-12-01: "합치기 작업을 끝까지 진행해. 조건을 통과한 PR은 main에 병합해도 돼."

This is a conditional scope approval (see Approval Reuse in the release policy).
It covers this task only. Every PR must meet all of these conditions:

1. The automatic `Release Check` passes.
2. A before/after comparison of computed styles on the affected screens shows
   no difference, or only differences that move CLAiR to the open source look.
   The PR body lists those differences.
3. The PR does not touch the database, RLS, permissions, billing or payment
   logic, or real data.
4. The curated demo charts (마루, 망고) are not edited.

Every merge also follows the release policy: Ready Preview for the exact head,
recorded SHAs, scoped smoke and a rollback candidate. Automatic Preview is
held, so each PR gets a one-off Preview.

Stop and report when verification cannot be fixed inside the scope, when the
work needs a database, security or permission change, or when it needs new
cost, external publication or real data.

## Stages

| Stage | Content | State |
| --- | --- | --- |
| 1 | Read-only comparison: 58 token pairs (29 equal) and 39 rows of overlapping components | done |
| 2 | Safety net: computed-style capture and a browser smoke group | done (PR #1179, `e3d049c3`) |
| 3 | Tokens (PR #1187, `69b52685`) and the Base UI upgrade (PR #1188, `4e98300c`); size checked again: continue | done; text, command and status colours followed in PRs #1193 and #1194 |
| 4 | Components in batches | done: batch 0 (#1192) and batches 1–11 (#1195–#1210). Batch 12 (task card, queue group, patient context bar) is classified CLAiR-only instead |
| 5 | Classify the components that only CLAiR has | done (see Stage 5 below) |
| 6 | Figma file and design system artifact | done 2026-12-04 (see Stage 6 below) |
| 7 | Release preparation for the open source system | decisions recorded (see Stage 7 below); release actions are 승욱's, outside this repo |

## Stage 2: Safety Net

### Computed-style capture

`scripts/style-snapshot/` opens 30 screens and states in mock auth mode. It
records what the browser renders: font, colour, spacing, border, shadow, size
and position. For up to 120 controls per scenario it also records the forced
hover and focus styles. Scenarios without interaction states are left out.
Keys use visible text and accessible names, not DOM paths, so a snapshot stays
comparable after a component is replaced.

```bash
NEXT_PUBLIC_AUTH_MODE=mock npx next dev -H 127.0.0.1 -p 3410
npm run styles:capture -- --base http://127.0.0.1:3410 --out <folder>
npm run styles:diff -- <before folder> <after folder> [--geometry]
```

Rules for a comparison:

- Capture the base commit and the candidate on the same computer. Text
  geometry depends on the font engine of the operating system.
- Restart the server before each capture. Mock stores keep changes until the
  server stops.
- Put the grouped `styles:diff` output in the PR body.
- The tool only runs against `localhost` or `127.0.0.1`.

The baseline is not committed. It is about 15 MB, it would change with every
batch, and it is valid only on one operating system. Each PR captures its exact
base commit instead.

Limits: no canvas, pseudo-element or image content, and no dark mode. A state
that has no scenario is not measured. Open each new state in a new scenario.

### Browser smoke

`npm run test:smoke` runs 14 tests from `tests/smoke`. They check nine main
screens, the login form, a menu, a dialog, a select and the reception form.
They also check keyboard use, focus return and uncaught page errors. The tests
only open and close surfaces, so they do not change the mock stores.
`.github/workflows/smoke.yml` runs them on each PR. The job is not a required
check, and branch protection is unchanged.

## Stage 3: Tokens

The shadcn CLI (4.23.1) installed the open source `foundations` item into
`src/app/globals.css` from the local registry. `docs/design/system/DESIGN.md`
(section "Open source tokens") holds the rules.

- 53 CLAiR tokens now point to open source tokens. Of these, 28 already had the
  same value. The theme block keeps CLAiR's value for the other 25, so screens
  do not change.
- The theme block also sets `--brand`, which stays a CLAiR value, and repeats
  the open source `--selection` formula. `shadcn.css` defines `--selection`
  outside a cascade layer, so it would replace the installed value.
- Both systems define `--selection` with different meanings. CLAiR's definition
  is removed, together with its unused `--selection-border`. Its only user,
  `compact-flow-summary.tsx`, now uses `--emr-state-selected`, which was its
  value before. `shadcn.css` is a generated file and is not edited.
- `--ring` and `--focus` stay separate. The CLAiR ring is drawn at 50%, while
  the open source focus colour is drawn as a solid outline.
- The capture now compares colours as sRGB bytes, so two notations of one
  colour are equal. At very low opacity, tiny colour differences can be
  rounded away.

## Stage 3: Base UI Upgrade

The open source components need Base UI `^1.9.0` and `lucide-react`, so both
are updated before any component is replaced. Base UI moves from 1.7.0 to
1.9.0, and BlockNote uses the same copy. `lucide-react` is a new direct
dependency that no app code imports yet.

Existing specs were compared by failed title, not by count, on the code before
the token merge. Each version ran with its own fresh mock server:
`app-shell`, `reception`, `billing` and `button-group-contract`, 199 tests.

- 1.7: 54 failed. 1.9: 55 failed. Every title that failed on 1.7 also failed
  on 1.9.
- The only extra title on 1.9 was the `reception.spec.ts` test "patient
  guardian registration links an existing guardian to a new patient". It failed
  when it clicked `비숑 프리제` in the breed list, because the list disappeared.

This is a known flaky test. It also fails on 1.7, on the same line and in the
same way. The cause is not known.

| Runs of the breed list | 1.7 failed | 1.9 failed |
| --- | ---: | ---: |
| Original test (first run, then 10 and 40 repeats) | 1 of 51 | 3 of 51 |
| Choose with Enter, then type again after 0 to 300ms | 0 of 120 | 0 of 120 |
| The same, after a click on the remove button, 0 to 150ms | 0 of 119 | 0 of 119 |

These numbers do not show that 1.9 fails more often (Fisher's exact test, one-sided,
p = 0.31). They also do not prove that the rates are equal. The sample can miss
a small increase.

## Stage 4, Batch 0: Dead Text Classes

In CLAiR, `.emr-control-text` and `.emr-control-text-compact` override the
Tailwind text, leading and tracking classes at a call site. They also override
the `emr-text-*` classes. The open source components use `type-*` classes, and
there the call site's class wins. A plain swap would therefore make classes
that have no effect today change the text. This batch removes those classes
before any component is swapped.

- An AST scan found 66 call sites of `Button`, `Input`, `Textarea`,
  `SelectTrigger` and `Toggle` with such classes. 60 were edited.
- 5 sites keep `emr-control-text-compact`, because it does apply there.
- 1 site is not a shared component: the order category `Toggle` in
  `chart/module.tsx` comes from `@ui-sdk/react`. The first version of the
  codemod matched the name only and edited it, and the buttons grew from 12px
  to 13px. The capture found this, and the edit was undone. The other 65 sites
  import the shared components. Codemods must check the import source.
- 4 of the 60 sites have a dynamic size and were edited by hand. Their text
  classes apply only at sizes that set a control text class.

## Stage 4: Text And Command Colours

Six theme values are removed, so CLAiR uses the open source values for them.
This is the first visible change of the merge. Contrast on `#ffffff`, CLAiR to
open source:

| Token | CLAiR | Open source | Contrast |
| --- | --- | --- | --- |
| `--fg-secondary` | `#323238` | `#3f3f46` | 12.74 to 10.44 |
| `--fg-placeholder` | `#8b8b95` | `#8b8b96` | 3.37 to 3.37 |
| `--fg-disabled` | `#a4a4ab` | `#9f9fa9` | 2.48 to 2.62 |
| `--fg-link` | `#0070ab` | `#0569a1` | 5.38 to 5.93 |
| `--fg-danger` | `#e7000b` | `#e20f1b` | 4.77 to 4.86 |
| `--command-hover` | `#28282c` | `#27272a` | 14.68 to 14.89 |

Secondary text becomes a little lighter. The other values move by one step or
less. Disabled text stays below 4.5:1, as before. WCAG does not require
contrast for disabled controls. The status colours keep CLAiR's values for now.

## Stage 4: Status Colours

The 19 status values are removed from the CLAiR theme, so CLAiR uses the open
source status colours. The theme block now holds only `--brand` and the
`--selection` formula. Contrast of the text colour, CLAiR to open source:

| Status | Background | Border | Text | Text on its background | Text on white |
| --- | --- | --- | --- | --- | --- |
| neutral | `#f7fafc` → `#fafafa` | `#e2e8f0` → `#e4e4e7` | `#2d3748` → `#3f3f46` | 11.44 → 10.01 | 11.99 → 10.44 |
| info | `#ebf8ff` → `#eff6ff` | `#90cdf4` → `#bfdbfe` | `#2c5282` → `#193cb8` | 7.36 → 8.11 | 7.97 → 8.82 |
| hold | `#f1fbf9` → `#f0fdfa` | `#b5e4dd` → `#96f7e4` | `#166861` → `#015f5a` | 6.25 → 7.23 | 6.59 → 7.54 |
| warning | `#fffaf0` → `#fff7ed` | `#fbd38d` → `#fed7a9` | `#9c4221` → `#9f2d00` | 6.28 → 6.94 | 6.53 → 7.37 |
| success | `#f0fff4` → `#f0fdf4` | `#9ae6b4` → `#b9f8cf` | `#22543d` → `#016630` | 8.45 → 6.81 | 8.74 → 7.13 |
| danger | `#fff5f5` → `#fef2f2` | `#feb2b2` → `#ffcaca` | `#9b2c2c` → `#9f0712` | 7.04 → 7.64 | 7.53 → 8.36 |

The danger hover background moves from `#fed7d7` to `#ffe2e2`. The danger text
on it moves from 5.70:1 to 6.85:1. Every pair passes 6:1. The schedule shifts
`clinical`, `reception` and `leave` point at the info, success and warning sets,
so they change too. The schedule screen is not among the 30 captures. These 9
tokens were checked only as token values. Other product-only tokens with their
own status-like colours keep CLAiR's palette (see `DESIGN.md`).

Three existing tests checked old status colours and are updated to the new
values: `billing-patient-context-visual.spec.ts`, which checks the warning
background of the `미납` badge and the memo, `chart.spec.ts`, which checks the
danger and info colours of the vital delta badges, and `design-tokens.spec.ts`,
which checks the info text colour.

## Stage 4, Batch 1: Button

CLAiR uses the open source button. The shadcn CLI installed it into
`src/components/clinical/button.tsx` from the local registry, with the new
`--control-xl` (40px) token. Every `Button` and `buttonVariants` import (198
files) points at it, and `src/components/ui/button.tsx` is removed.

- The open source button has no `tiny` size and no `roundness` prop. The 6
  `tiny` sites use `icon-xs` plus classes that keep the 18px square, 4px
  corner and 14px icon. The 8 `roundness="round"` sites use `rounded-full`.
- The old button forced an 8px corner and drew its own focus ring, so caller
  corner classes other than 8px and caller focus ring classes had no effect.
  They are removed (26 lines in 21 files), so buttons keep the 8px corner and show one
  focus indicator.
- The button group keeps its 36px large icon segment with `size-(--control-lg)`.

Visible changes, all from the open source button (30 captures, button gallery
excluded):

- Focus: a 2px solid outline, 2px away, replaces the 3px soft ring.
- Letter spacing is 0 instead of 0.2 to 0.3px, so labels get up to 7px
  narrower.
- `sm` buttons have 10px side padding instead of 8px, and a leading or
  trailing icon no longer reduces the padding on its side.
- The icon gap follows the size: 4px for `xs` and `sm`, 6px for the others.
- `icon-sm` icons are 14px instead of 12px.
- Hover adds no larger shadow; the primary button rests at the small shadow.
  Disabled buttons have no shadow.
- `secondary` uses the hover tint instead of the light grey fill.
- Ghost and outline buttons keep their own text colour on hover and while
  expanded instead of turning near-black.

The largest width change is 6.5px. No button changed height and no captured
container changed size, so nothing wraps.

## Stage 4, Batch 1b: Button Group, Toggle And Toggle Group

The shadcn CLI installed the open source button group, toggle and toggle group
into `src/components/clinical`. The CLAiR versions and their stories are
removed; short stories cover the open source API.

- Split actions (8 files) use `Button` and `ButtonGroupSeparator` inside the
  open source `ButtonGroup`. The menu segment uses the icon size that matches
  the group size. One group without a name gets `aria-label="호출"`.
- The filter toggle keeps its own pressed colours on the open source toggle.
- The chart view switch and the operating day picker use the open source
  toggle group. CLAiR's 32px `sm` maps to the open source `default` (32px).

Visible changes, all from the open source parts (30 captures against `main`
`cc78a3f6`):

- Split actions with the `outline` variant keep the button borders and the
  small shadow; the old group removed both. The join squares the inner corners.
- Toggle groups are one joined row of outline toggles. A pressed item gets an
  ink border and a darker fill. The grey track of the old `primary` variant
  is gone.
- Focus uses the 2px outline, as on buttons.

The largest width change is 25.5px, on the day part example in the component
gallery. No captured container changed size.

## Stage 4, Batch 2: Input And Textarea

The shadcn CLI installed the open source input and textarea into
`src/components/clinical`. Every import (76 files) points at them, and the
CLAiR versions are removed.

- The open source input is a native `<input>`, not the Base UI input, so 55
  `onValueChange` handlers become `onChange` handlers that read
  `event.target.value`.
- Combobox and autocomplete inputs reuse `inputClassName` and keep 32px with
  `h-(--control-md)`.
- Four borderless search inputs inside framed containers hid their focus ring
  with `focus-visible:ring-0`. They now hide the focus outline with
  `focus-visible:outline-none`, so they look as before.
- One caller text class that the old input hid (`md:text-[15px]` on the global
  search input) is removed.
- CLAiR `Field` stays. It has field sets, legends, groups and an orientation
  that the open source `Field` does not have. Stage 5 classifies it.

Visible changes, all from the open source input (30 captures against `main`
`b83953d3`):

- Focus: a 2px inset outline and a darker border replace the 3px soft ring.
- Letter spacing is 0.
- Inputs have a white panel background instead of a transparent one.
- Read-only inputs get the muted background.
- Invalid inputs keep the red border without the red ring.
- Textareas start at 72px instead of 64px, so the lab and imaging opinion
  panels grow by up to 16.5px.

## Stage 4, Batch 3a: Checkbox And Switch

The shadcn CLI installed the open source checkbox and switch into
`src/components/clinical`. Every import (27 files) points at them. The CLAiR
versions and the two checkbox vector files they used are removed.

- The open source switch has one size, so 14 `size` props are removed.
- The primary diagnosis checkbox keeps its brand colour. The table checkbox
  wrapper sets the border and fill on the box instead of on `::before`.
- Radio moves in batch 3b with the segmented control and tabs.

Visible changes, all from the open source parts (30 captures against `main`
`ac39e2c6`):

- Checkboxes show a grey 1px edge (`--fg-tertiary`) instead of the faint
  inner box with a shadow. Checked boxes use the command ink and a 12px
  Lucide check instead of the exported vector.
- Switches are 36×20 instead of 32×18, with an outlined off state and a 14px
  thumb drawn as a border. The billing switches in chart order rows get 4px
  wider.
- Focus uses the 2px outline.

## Stage 4, Batch 3b: Segmented Control And Radio

The shadcn CLI installed the open source segmented control and radio group
into `src/components/clinical`. The CLAiR versions are removed. The open
source segmented control first gained an item `aria-label` and a group
`disabled` (open source commit `4edeb26`), because CLAiR uses both.

- Segmented control: the `pill` and `tabs` variants become the one open source
  look. Heights are kept: `xs` and `sm` map to `sm` (28px), `md` and the pill
  default map to `md` (32px). Six `itemClassName` overrides are dropped. The
  home view switch keeps its item names; its two tooltips go.
- Radio: each `<label>` wrapper becomes `RadioGroupItem`, which renders the
  label itself. Names and disabled states are kept. The registration mode
  cards drop their focus-within ring, because the radio shows the focus
  outline.

Visible changes, all from the open source parts (30 captures against `main`
`0af30304`):

- Segments use the grey track with a white raised selection, 12px text and
  letter spacing 0. The former pill filters (dark selected pill) take this
  look too.
- Counts are tertiary grey after the label.
- Radios use the command ink fill with a white dot instead of a dot on white.
- The billing payment method grid now holds both rows inside its track. The
  old track was fixed at 24px, so the second row sat outside it.

## Stage 4, Batch 3c: Tabs

The shadcn CLI installed the open source tabs into `src/components/clinical`,
and the CLAiR tabs are removed. `Tab`, `TabGroup`, `TabPanel`, `TabsTrigger`
and `TabsContent` become `TabsTab`, `Tabs` and `TabsPanel`. The `default` and
`line` variants become the one underline look. CLAiR-only `group-data` classes
become plain classes, so the profile panel keeps its underline position.

`LineTabs` stays as a thin CLAiR wrapper. It keeps the items API and the
re-click that callers use to reopen a collapsed group. It is now built on the
open source tabs instead of a toggle group. Its `size` and `itemClassName`
props go: every product caller used the 14px size that the open source tab
has.

Visible changes, all from the open source tabs (30 captures against `main`
`880503f8`):

- Inactive tabs use `--fg-tertiary`, and the active tab keeps a 2px ink
  underline. Profile panel tabs get about 2px narrower.
- Line tabs are 36px tall instead of about 27px, with the hairline under the
  row. In dispensing, the order list below the filter tabs moves down 10px.
- Focus uses the 2px outline.

## Stage 4, Batch 4: Select

The open source `Select` is one component with an `items` list of plain text
labels. CLAiR composes trigger, value, groups and items in 93 places. Many
triggers show custom content, many option lists are conditional, and the
popup hides while a page loads (`usePagePortalVisibility`). A swap would
rewrite those screens. So CLAiR keeps its composable select and its popup
behaviour, and takes the open source select look. Stage 5 classifies the API
as CLAiR-only.

- The trigger uses the open source border, background, type, height and
  padding, the focus border with the inset outline, and the 16px or 12px
  chevron.
- The list is bordered, raised and uses the open source enter motion.
  Options have the hover tint and a check on the right.
- One caller focus ring on a select trigger is removed.

Visible changes (30 captures against `main` `dcc16864`):

- Triggers have no vertical padding and letter spacing 0. Small triggers use
  13px text and a 12px chevron.
- Options use 13px text and 8px side padding. The check sits at the right of
  the row instead of in a reserved 32px gap.
- Lists get 4px inner padding and grow by up to 12px.

## Stage 4, Batch 5: Combobox, Autocomplete, Command And Code Input

The open source combobox and autocomplete are single components with an
items list, and the open source command is built on Base UI. CLAiR composes
these parts over the UI SDK and cmdk, with the module side panel and page
loading hooks, in six product files. As with select, CLAiR keeps its parts
and takes the open source look. Stage 5 classifies the APIs as CLAiR-only.

- Lists are bordered and raised with 4px inner padding. Options use 13px
  medium text, 6px corners and the hover tint.
- The command input box takes the open source input look and focus outline.
  Group headings and shortcuts use 12px tertiary text.

The one-time code input stays as it is. It is on the sign-in screen, and a
swap would change its input library and paste behaviour. That needs a
sign-in test with a real code, so it goes to the stage 5 list.

Visible changes (30 captures against `main` `085dcf0d`): option text is 13px
medium instead of 14px regular, option corners are 6px, and the workspace
switcher list grows by 8px. No focus indicator is lost, and no name changes.

## Stage 4, Batch 6a: Separator, Skeleton And Card

The shadcn CLI installed the open source separator, skeleton and card into
`src/components/clinical`. Every import (44 files) points at them. The CLAiR
versions are removed, and their stories moved.

- The open source separator draws a border, so three caller background colours
  become border colours.
- The open source card has one density, so seven `size` props go. The chart
  finance cards removed their padding only for the small size. They now
  remove it directly, so their height stays.

Visible changes (30 captures against `main` `95be5764`):

- Cards use the open source border and 10px corners, with no ring or shadow.
  Card titles are 15px semibold, and descriptions are 13px tertiary.
- Separators are 1px borders in `--line`.
- Skeletons use the `--state-active` tint with 6px corners and stop pulsing
  under reduced motion.

## Stage 4, Batch 6b: Badge And Status Badge

The shadcn CLI installed the open source badge and status badge.

- `Badge` becomes a thin CLAiR wrapper on the open source badge, and its 147
  call sites stay. The open source badge has no tone on purpose. CLAiR still
  marks urgent requests, unpaid bills, archived members, needed actions and
  save errors with danger, and some facts with emphasis. So the wrapper keeps
  the CLAiR variant names: `destructive` maps to the danger status tokens,
  `default` to the command ink, `secondary` to `neutral`, `outline` to
  `outline`, and the `count` size to the `count` variant.
- `EmrStatusBadge` keeps its Korean label API and renders the open source
  `WorkStatusBadge`, so the tone and icon are fixed per status. `조제중` maps
  to in progress. Unknown labels use the neutral `StatusBadge`.
- Two advanced search selectors follow the new `data-variant="neutral"`.

Visible changes (30 captures against `main` `53d502f8`):

- Badges are chips with 6px corners instead of pills. They have no
  transparent border, 6px side padding and letter spacing 0, and are about
  2px narrower.
- Count pills are 20px instead of 16px, so each chart order category tab gets
  4px wider.
- Status badges use the Lucide work status icons. Danger badges use the danger
  status set.
- Because badges are narrower, the patient context bar fits on the captured
  screens, and its "scroll to end" button is disabled there.

## Stage 4, Batch 6c: Avatar And Scroll Area

The open source avatar has three sizes. It has no rounded-square shape, group,
count or corner badge, which CLAiR uses for workspace logos and staff lists.
The open source scroll area reserves room beside its content for the
scrollbar and requires a name. It has no viewport ref or class props, which
CLAiR callers use. So both stay CLAiR components and take the open source
look. Stage 5 classifies their APIs.

- Avatar: the `--line` hairline, the muted ground, and 12px medium initials
  (11px at 24px). Sizes follow the control heights. It also takes the open
  source naming rule: an unnamed avatar is hidden from assistive technology,
  and a named one is an image.
- Scroll area: the inset focus outline, and a 6px bordered thumb that darkens
  on hover and while scrolling.

Visible changes (30 captures against `main` `41534dda`): scrollbar thumbs are
6px bordered thumbs instead of 7px grey bars, and avatar initials use the open
source type. No added or removed entries, and no focus indicator is lost.

## Stage 4, Batch 7: Popover, Tooltip And Menus

CLAiR popups hide while a page loads, and some join the module side panel.
The open source popups do neither. As planned for popups, CLAiR keeps its thin
wrappers and takes the open source look.

- Popover: a bordered raised panel with 13px text, 12px padding and the open
  source enter and exit motion. The title is 14px semibold, and the
  description uses the secondary text colour.
- Tooltip: command ink, 12px medium text, 6px corners, no arrow and fast
  motion.
- Menus: a bordered raised list. Items are 13px medium with 6px corners, 8px
  padding and the hover tint, and they tint when Base UI highlights them.
  Danger items use the danger status text. Labels and shortcuts are 12px
  tertiary, and separators are borders. Menu widths stay.

Visible changes (30 captures against `main` `670147e8`): menu items are 13px
with 8px padding, panels are bordered with the soft shadow, and the columns
menu grows by 26px. The captures' forced focus no longer tints an item,
because items tint on Base UI's highlight. Base UI sets it for keyboard and
pointer. No added or removed entries, and no focus indicator is lost.

## Stage 4, Batch 8: Dialog And Sheet

CLAiR dialogs hide while a page loads, join the module side panel and can turn
motion off. The CLAiR sheet opens from four sides. The open source dialog and
sheet do none of this, so CLAiR keeps its parts and takes the open source look.
The confirm dialog and the EMR dialog shell build on these parts and follow
them.

- Scrim: the open source scrim instead of a light tint with blur.
- Dialog: 12px corners, a line border, 20px padding, the raised shadow and
  14px text. The title is 15px semibold, and the description uses the
  secondary text colour. The footer is a plain row instead of a grey band.
- Sheet: a strong line border, the raised shadow, a 15px semibold title and a
  12px tertiary description.

Visible changes (30 captures against `main` `bbdfd5f1`): dialogs gain the 1px
line border, so their content is 2px narrower. They also take the raised
shadow and the darker scrim. The global search footer takes the dialog's 20px
line height and grows by 4.5px. No added or removed entries.

## Stage 4, Batch 9: Inline Alert And Empty State

The inline alert tones already use the open source status tokens. The EMR
inline alert now also takes the open source shape: Lucide severity icons, 14px
type, 8px corners and a 6px icon gap, with tighter title and action spacing.
The icon box layout, the dismiss action and the severity API stay.

The EMR empty state stays as it is. Its motion icons, size tiers and gradient
icon surface are product design that the open source empty state does not
have. Stage 5 lists it as CLAiR-only.

Visible changes (30 captures against `main` `217f54fb`): alerts are up to 4px
shorter, so the content below them moves up, and they use the Lucide icons.
No other style change, and no added or removed entries.

## Stage 4, Batch 10: Toast

The open source toast is built on Base UI. CLAiR uses sonner, with 193 toast
calls. CLAiR keeps sonner and every call, and takes the open source toast look.
The open source rule says a failed save must not be shown only in a toast.
That is a product task, not part of this merge.

- The panel has the `--line` border, 8px corners, `shadow-md` and 14px body
  type with a medium title.
- The success, information, warning and error icons are Lucide icons in the
  status text colours.
- The close button uses the tertiary text colour and 6px corners. It shows
  the hover and active tints and the 2px focus outline.

The 30 captures never open a toast. Instead, a browser script opened the
gallery's success and error toasts on `main` and on the branch, and compared
their computed styles. Before: 12px corners, a `--line-strong` border, the xl
shadow, 13px text, and icons in the text colour. After: the values above,
with a green success icon and a red error icon.

## Stage 4, Batch 11: Table

The CLAiR table parts take the open source table look: 13px body type, a 12px
medium secondary head on the muted ground, line borders, and the hover,
expanded and selected tints. Heights, padding and the CLAiR density and scroll
layout stay.

The EMR data table keeps its own surface CSS. That CSS sets 14px medium rows,
the row state grounds for draft, confirmed, error and disabled, and pinning,
and it overrides these parts. Stage 5 lists it as CLAiR-only.

Visible changes (30 captures against `main` `a91e913e`): head cells use the
12px type with a 16px line height. Head rows get the muted ground, so the
capture lists them as 30 new boxes, and the last row drops its border. No
name changes, and no focus indicator is lost.

## Stage 5: CLAiR-Only Components

Every shared part now falls into one of four classes.

- **Swapped (16).** CLAiR uses the open source file unchanged in
  `src/components/clinical`: badge (base), button, button group, card,
  checkbox, input, radio group, segmented control, separator, skeleton, status
  badge (base), switch, tabs, textarea, toggle and toggle group.
- **Thin wrappers (5).** `ui/badge` adds the CLAiR tone variants.
  `emr/status-badge` adds the Korean label API. `ui/line-tabs` adds the items
  API and the re-click. `emr/filter-toggle` adds the product pressed colours.
  `emr/table-checkbox` adds the brand tone.
- **Open source look on a CLAiR part (13).** These parts take the open source
  classes and tokens and keep the CLAiR API: select, combobox, autocomplete,
  command, popover, tooltip, dropdown menu, dialog, sheet, avatar, scroll
  area, table, sonner toasts and the EMR inline alert. They keep the API
  because CLAiR composes parts or carries product behaviour (page loading
  visibility, the module side panel) that the open source parts do not have.
- **CLAiR-only.** The sign-in code input, field sets, the EMR empty state, the
  EMR data table surface, the task card, the queue group and the patient
  context bar stay as they are. So do the other `emr/*` compositions, which
  follow the open source look through the parts above.

A part moves from "look" to "swapped" only after the open source system gains
the missing feature. Each such change goes to the open source system first.

## Stage 6: Figma Files And Design System Artifact

Done 2026-12-04 in a separate Figma session, finished from the project thread.

- Code Sync Figma file (`H9VZtTe7IfDiIq5dpTf17F`): three pattern pages
  added, `PatientContextBarPattern`, `QueueCardPattern` and
  `StatusBadgePattern`; the cover and Overview now count 6 patterns. The
  조제/처치 screen was left out.
- Library Figma file (`YdJ3nUPFnW2rfwZaVnPTi6`): a public `StatusPattern`
  page with its rules; the Overview lists it and says that pattern pages hold
  a guide frame and no component set.
- Design system artifact: matching pattern cards for the same three patterns
  (6 pattern cards in all), built from the Figma pages and
  `src/app/design-system/patterns/pattern-examples.tsx`.

Not done here: the artifact `tokens.json` and the older component cards still
show values from before the merge (승욱 chose to add the pattern cards only).

## Revision Round ("합치기 후 다듬기", 2026-12-02/03)

승욱 reviewed Production and the Figma files and gave 19 revision requests;
then "정리해. 병합은 같은 조건으로 해도 돼" (same four conditions) and later
"나는 미리 다 승인 권한을 넘겼기 때문에 더이상 승인 문의 없이 계속 진행해. 7단계 끝까지."
A survey compared 합치기 전 (`e3d049c3`) and 합치기 후 (`64f41ce9`) screen by
screen and added a layout check (wraps, scroll boxes, cut text) beside the
style capture. Rule for exceptions: a missing need goes into the open source
component as an option, a CLAiR-only need into a named CLAiR option, a layout
need into that screen's layout; no restyling call-site classes.

- #1212: `xs` segmented control for the side panel list headers (tabs and icon
  buttons on one row again); unchecked checkbox, radio and switch edges
  `fg-placeholder`; profile tab row no longer clips the active underline; mini
  calendar selected date in ink; three missed capture scenarios.
- #1213 closed unmerged: 승욱 reversed the focus decision ("포커스링은 예전
  상태로 되돌리자"). #1214 brings the soft 3px ring back through theme
  variables that the open source focus utilities now read; login keeps its
  blue focus.
- #1215: quiet pressed toggle (12% `state-pressed`), `filled` toggle group for
  운영 요일; scroll area thumb `#d4d4d4`/`#9f9fa9`, 4px from the edge, vertical
  bar over the content and shown on hover, scroll or focus; dialog shell bodies
  that scroll use the scroll area.
- #1216: open source `StateIcon` (eight states, new 요청 icon) in work status
  badges and the side panel queues; inpatient caution tags keep their slate
  tint as a CLAiR-only tone; illustration icons and their rule in the gallery.
- #1217: weekday of a calendar date read in UTC (removes the React #418 on the
  component gallery in Korean time).
- Side panel group title, 승욱's request on 2026-12-03 (PR "remove the unused
  group title indicator bar"): the grey vertical bar at the left of the title
  is removed from `EmrSidePanelCollapsibleGroup`, with its props
  `indicatorVisible` and `indicatorClassName`. Every screen already had it
  off, so no screen changes. `indicatorColorToken` is now `statusColorToken`;
  it still picks the fallback state icon. The story `IndicatorAndPlainCount`
  is now `PlainCount`.
- Two more title bars, 승욱's request on 2026-12-03 (PR "remove the unused
  title bars from the order summary and list group"): the 3×18px vertical bar
  is removed from `OrderQueueSelectionSummary` (left of the patient name) and
  from `EmrListGroup` (left of the group label). The first has no caller
  outside its story; the second is used only by the two design system gallery
  examples and its story. No work screen changes. The status text of the
  order summary stays.
- Both components deleted, 승욱's decision on 2026-12-03 ("둘 다 부품 자체를
  지워"; PR "remove the unused order summary and list group components"):
  `OrderQueueSelectionSummary` (file and story) and `EmrListGroup` (function,
  props type and its `CollapsedGroup` story) no longer exist. The two gallery
  examples and the `EmrSubpanel` story now group their rows with
  `EmrSidePanelCollapsibleGroup`, the group the work screens use. No work
  screen imported either component, so no work screen changes.
- The open source system was renamed Rounds UI (local `main` `23350c8`, no
  remote). Its notices now list the licence of every installed runtime package.

## Stage 7: Release Decisions (2026-12-04)

승욱 accepted every recommendation on 2026-12-04 ("오케이 추천대로"):

| Topic | Decision |
| --- | --- |
| Trademark | Not filed now. Decide after public reception. `rounds-ui` was free on npm on 2026-12-04; `round-ui` exists. |
| Domain | None bought. Start on a free host address. |
| GitHub | New organisation `rounds-ui` (availability not checked). |
| Repository | Push to a private remote first, check history for secrets and real data, then make it public. |
| Licence | MIT. |
| Contrast | Keep the current CLAiR values as default; high contrast becomes an optional theme. |
| Site and registry | Vercel free plan. No paid plan. |
| npm | Not now. Distribute through the shadcn-style registry; npm later. |
| Figma | View-only link from the site until the Figma clean-up finishes; Community publication after that. |
| Streamline files | Deleted: the two unused `*-streamline-plump.svg` files in `src/assets/figma/illustrations/`. Archived reports and `output/billing-guardian-context-bar-proposal.html` keep their old paths, so those images no longer load. |
| Review | PR-113, PR-111 and PR-109 accepted and moved to `done`. PR-109's accessibility findings stay open as separate work. |

Remaining actions belong to 승욱 and happen outside this repository: create
the GitHub organisation, push the local Rounds UI repository to a private
remote, run the history check, connect the Vercel project, then make the
repository public. Each is a remote action that needs its own go-ahead.

## Out Of Scope

Database, RLS, permission, billing and payment changes; the status model, save
recovery and work-entry authority rules; real data; publication of the open
source system; the Figma file.

## Verification

Evidence for each PR is in its body. Stage 2 evidence:

- Two captures of unchanged code: 30 scenarios, 29,334 entries, no difference.
- Detection check: one letter-spacing token was changed temporarily. The diff
  reported the 14px controls and texts that use it (0.196px to 0.28px). The
  change was reverted.
- Browser smoke: 14 of 14 passed in three consecutive local runs.

Stage 3 evidence for the token PR, on Base UI 1.7 on both sides:

- Computed styles: `main` `e3d049c3` was captured twice, with no difference.
  `main` against the token branch: 30 scenarios, 29,334 entries, no difference
  in style, position or size.
- Token values in the browser, light and dark (1,041 tokens each): only
  `--selection` and the unused `--selection-border` differ, as described above.
- Browser smoke: 14 of 14 passed.
- Four specs that use or read these tokens (36 tests): 12 tests already fail on
  `main`. The branch had one more failure: the border scale test checked the
  source text of `--input`. Its colour checks passed. The source check now
  expects the new aliases.
