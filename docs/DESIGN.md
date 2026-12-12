# Meridian design brief

**Audience and purpose.** This is the fictional Demo Broadcasting Corporation workspace. Each screen should help a presenter establish which decision is needed, who has authority, and what the evidence supports. Presenters must always know which role, time window and draft they are showing. No screen certifies performance.

## Hierarchy and navigation

A white and teal broadcast mark introduces Meridian on a deep navy rail. Plain navigation groups show only the current persona’s permitted destinations. The active item uses a distinct edge, a contrasting background and current-page semantics. A quiet header provides the working context, the selected identity and a limited set of actions. A clear mode notice differentiates the local service from the single-device rehearsal. The portable copy must state that it has no access controls. Reset is available only in that copy and requires confirmation.

Opening a section should put the decision first. Keep secondary detail within reach in a panel or keyboard-accessible drawer. Avoid welcome banners, dashboard decoration, unrelated trend figures and simulated approvals. The workspace uses these starting points.

| Audience | Opening question | Primary destination |
|---|---|---|
| Data owner or department head | What is due, returned or awaiting endorsement? | My Work |
| M&E | What needs evidence or a review decision? | Reporting cycle |
| Executive | How much of the result is measured, rated and verified? | Performance |
| Board | What decision is still outstanding and what would justify closure? | Board business |

## Visual system

Use locally bundled Inter Variable with system sans-serif fallbacks, tabular numerals for comparable values, semibold labels and strong sentence-case headings. Body copy starts at 16 px, labels at 14 px, ancillary text at 12–13 px. Space elements in 4 and 8 px increments. Surfaces use 6 px corners, thin dividers and compact padding. Reserve shadows for floating layers. The white work area sits on a cool grey background. Use teal for primary actions, blue for contextual detail and amber or red for exceptions. Keep normal text dark.

| Pair | Foreground | Background | Calculated contrast |
|---|---|---|---|
| Reading | #132739 | #FFFFFF | 15.25 to 1 |
| Secondary | #53667A | #F6F8FA | 5.56 to 1 |
| Action | #FFFFFF | #006F64 | 6.07 to 1 |
| Rail | #EEF5FD | #102438 | 14.36 to 1 |
| Rail captions | #8BA4BF | #102438 | 6.13 to 1 |
| Focus on light surfaces | #1D4ED8 | #FFFFFF | 6.70 to 1 |
| Focus on the rail | #38D7BA | #102438 | 8.71 to 1 |
| Positive | #00645C | #E2F5F0 | 6.23 to 1 |
| Attention | #824509 | #FEF3DE | 6.81 to 1 |
| Risk | #9F311B | #FDECE9 | 6.26 to 1 |
| Information | #376681 | #EAF4FB | 5.57 to 1 |

These are planned pairs calculated from relative luminance. Verify the rendered combinations independently, including hover, selected, error, disabled and focus states. Charts must name the measure, unit, period and denominator in text. Use direct labels, a marker for the target and an accessible list or table of actual values. Prefer a zero baseline and avoid arbitrary clipping of above-target results. Indicate missing values with a reason and never plot them as zero. Keep actuals, calculated ratings and human judgements distinct.

## Component responsibilities

- The shell supplies a skip link, primary navigation, current persona, context controls, sign-out and a distinct offline reset. The parent supplies authorised sections, active page, current role options and scoped content, and clears old data on an identity change.
- Credential entry has explicit password and one-time code labels, relevant autocomplete hints, a visible busy state and an announced generic error. No secrets appear in hints or sample data.
- A page has one identifying heading. Panels use subordinate headings. Each button has a verb and an accessible name. Each status includes an icon and text. Mark redundant icons decorative.
- A field associates labels, hints and error text with a single input. Preserve native keyboard interaction. A drawer has a title, a visible close control and contained focus. Restore focus to the opener where it remains available. Escape dismisses transient overlays.
- Tables retain captions or accessible names, header associations, aligned numeric columns and a real link or button for every row action. A focused scroll region may pan horizontally on narrow screens. Surrounding controls and text must reflow without page-wide overflow.
- No data, denied access and unavailable data need distinct explanations. A stale revision message should preserve entered text where possible and direct the user to recheck current values before resubmitting.

## Review gate

Inspect each completed surface at 1440, 1024 and 390 px. Keep the rail persistent on broad screens. On smaller screens use a labelled menu and a modal navigation list. Let toolbar controls wrap, stack columns in reading order and keep decisions accessible without hover. Check long organisation names, role labels, text zoom, reduced motion, drawer heights, comfortable pointer targets, focus indicators and motion-free status changes. Keyboard tests cover navigation, persona selection, errors and closing overlays. Use an automated accessibility scan alongside manual inspection. A contrast calculation alone cannot establish WCAG conformance.

**Phase 1 status.** The proposed design vocabulary agrees with the role, evidence, authority and rehearsal boundaries in DOMAIN.md, DECISIONS.md and THREAT_MODEL.md. The palette ratios above were checked arithmetically. There is no rendered interface at this stage. Screens and implementation checks start after the phase 1 review.
