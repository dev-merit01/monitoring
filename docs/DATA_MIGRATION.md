# Workbook mapping and rehearsal

The two XLSX files contain fictional Demo Broadcasting Corporation records for 2026. They provide structural and arithmetic references. The assignment is deliberately smaller than a live broadcaster. No file from a real organisation belongs in this directory. Rebuild both with Python and XlsxWriter 3.2.9 using `python scripts/workbooks.py`. Formula caches are written from an independent decimal oracle. Only in a controlled QA environment may the two generated files be recalculated. No live importer should execute workbook formulas.

## Mapping and test ownership

Each named structural check in `tests/phase1.py` verifies the corresponding generated sheet is present, mapped and populated. The field groups below describe the intended destination. A structural pass does not assert that all pilot functions are implemented. Read header names and validated period labels, as row numbers are reference locations for the fictional files only.

| CEO tracker test | Columns or source cells | Destination and acceptance owner |
|---|---|---|
| struct:Instructions | B field, C explanation | Help. M&E checks column descriptions against headers. |
| struct:Summary Dashboard | A:C section and weight, D:K displayed quarter scores and contributions, F10 and A34 source statements | Historical totals and narrative. Evaluator retains all versions. |
| struct:CEO Q1 2026 | A:H reference, definition, unit, weight, targets and owners, I actual, J:L ratings, M:N derived result, O evidence, D65 overall, A68:B68 highlight | Q1 history. CEO office checks agreement against line contributions. |
| struct:CEO Q2 2026 | A:O as Q1, F Q2 milestone, D65 overall, A68:B68 highlight | Q2 moderation. Evaluator compares missing Agreed and dashboard discrepancy. |
| struct:CEO Q3 2026 | A:O as Q1, F Q3 milestone, D65 overall, A68:B68 highlight | Q3 plan. M&E keeps blank results and any future partial inputs separate. |
| struct:CEO Q4 2026 | A:O as Q1, F Q4 milestone, D65 overall, A68:B68 highlight | Q4 plan. M&E leaves unrated lines blank. |

| Integrated test | Columns or source cells | Destination and acceptance owner |
|---|---|---|
| struct:Guide | A topic, B instructions | Contextual help. M&E checks workflow. |
| struct:Dashboard | A:I status, O:P controls, A:M score summaries, A:H revenue, J:N supplement, A:K exceptions, A:F shared indicators | Executive view. M&E compares counts, denominators and periods. |
| struct:Dept_Gap_Matrix | A:B department links, C:F counts, G:K result, claim, gap, action and evidence | Department register. Heads confirm ownership. |
| struct:Measurement_Gaps | A:E definition, schedule and owner, F:G points, H:K value and evidence, L:M action and due | Survey register. Research checks measurement status. |
| struct:SP_Matrix | A:G definition and target, H:O quarterly pairs, P:T YTD, U:V ownership and links, W:Z evidence and claim | Strategic Plan. M&E validates scope and evidence period. |
| struct:CEO_Scorecard | B4 period, A:G section summaries, A:H line and benchmark, I:P ratings and basis, Q:S links, claim and assessment | CEO Q2 results. Evaluator checks rated and mapped weight. |
| struct:BC_Scorecard | B4 period, A:G summary, A:H line and benchmark, I:P ratings and basis, Q:S links and H1 evidence | Chair H1 results. Secretariat checks repeated lines and normalisation. |
| struct:Quarterly_Return | A:E ID and definition, F:I quarterly actuals, J:K forecast and status, L:M evidence and sign-off, N:P explanation, action and raw notes, Q:T claims, U:V assessment and note | Versioned submissions. Data owner preserves each period. M&E separates assessment from sign-off. |
| struct:Ratings_Log | A:H keyed contract line, I:L system and three human ratings, M:Q selected basis and contribution, R:T measured subset | Moderation. Evaluator checks order, flag and coverage. |
| struct:Narrative_Log | A:F identity, period, type, indicator and text, G:L cause, risk, action, owner, deadline, status, M:O source and reuse | Narrative and action. M&E keeps source lineage. |
| struct:Indicator_Register | A:G definition, unit and direction, H:J baseline and horizon, K:P annual, allowance and milestones, Q:T schedule and accountability, U:Y links and checks, Z notes | Indicator and target versions. M&E confirms benchmark authority. |
| struct:Contract_Map | A:F contract line and weight, G:H signed text and numeric target, I:M link, comparison and notes, rows 80–91 A:E section reconciliation | Signed lines. Secretariat preserves stated and summed points. |
| struct:Error_Log | A:E issue identity and source, F:J discrepancy, impact, action, owner and status | Quality cases. M&E confirms resolution. |
| struct:Source_Log | A:H document, origin, dates, state, affected IDs and notes, row 31 B:E receipt matrix | Source register. Records officer identifies duplicates and missing reports. |
| struct:Settings | A:C parameter, value and note, row 11 A:I controlled lists | Versioned rules. M&E separates proposed and approved settings. |
| struct:Calc | A:H metadata, I:N targets, O:T actuals, U:Z allowances, AA:AF ratings, AG:AM YTD, AN:AQ display helpers, AR:AT completeness | Rules oracle. QA compares period values and flags. |
| struct:Q3_Training_Detail | A:G programme, attendance, claims and evidence, D and F reconciliation | Programme register. HR distinguishes planned sessions from attended events and distinct people. |
| struct:September_Ministry | A:G monthly results, row 15 source comparison, rows 20 onward project risks, row 28 editorial context | Supplements. Planning separates project and monthly claims from accepted results. |

## Import boundary and example checks

Match the verified family and version before reading data. The rehearsal takes its Q2 source from `Quarterly_Return!G5` with the indicator key A5. Join to `Indicator_Register!A5` for the Q2 milestone N5. Join contract rows by I, then ratings by contract, period and reference. Do not join by name or reuse a Q2 assessment as an H1 decision.

The CEO tracker Q2 J9 is 5 with L9 blank. Column M9 must stay blank. The tracker D65 contribution total is 2.44 versus the stored summary 3.20 and narrative 3.30. The integrated CEO score is 5.00 on 57 points. The Chair score is 4.20 on 20 of 103 points. These answers represent different bases. Keep them all and reserve approval for moderation.

The replay oracle exercises the fixture’s positive targets, Sum and Latest, selected Q2 YTD, and quarter, half-year and full-year eligibility. It is a fixed reference with representative views, not an editable reporting template. Test additional boundaries separately against the hand examples in DOMAIN.md. For the pilot, record the source hash, sheet, cell, raw display, formula text, saved value, transformation, period, actor and import version. Stage ambiguous units, repeated links and source disagreements for review. Commit atomically and reverse by recording a new version.
