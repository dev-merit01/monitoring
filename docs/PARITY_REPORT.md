# Demonstration workbook comparison

**Result for phase 3 on 12 December 2026, Harare time.** Both fixed synthetic workbooks matched all 1,205 application comparisons. These cover all 945 stored formula results and 260 additional checks for keys, sections, weights, scope and values. There were no unexplained differences. Four deliberate source conflicts remain in the 12-line review sample. A matching calculation does not approve a source figure.

## Evidence and scope

- `RECALCULATE_FIXTURES=1 python3 tests/phase1.py` passed all 36 reference checks. LibreOffice independently recalculated disposable copies and matched 60 tracker formulas and 885 integrated formulas. The Python arithmetic checks read the two XLSX archives without importing application code.
- `node --import tsx --test tests/imports.test.ts tests/rules.test.ts` passed all 17 tests in the phase 3 comparison run. Five test the workbook boundary and replay. Twelve cover rule examples and properties. The workbook test fails on a skipped formula, mismatched result or changed check count.
- `node_modules/.bin/tsc --strict --skipLibCheck --noEmit --target ES2022 --moduleResolution bundler --module esnext packages/imports/index.ts tests/imports.test.ts` passed for this package. The project-wide release tests are recorded separately.
- Workbook generation and staging are separate processes. Run `python3 scripts/workbooks.py` to produce the Excel inputs with XlsxWriter 3.2.9. Run `node scripts/embed-fixtures.mjs` to package them only if their SHA-256 digests match the IDs reviewed in phase 1. File digests are also recorded in QA.md.
- The application reads cached values, formulas as inert text and labels from the embedded Excel archives. Any selected files are compared locally with the two approved identities. The stage and commit commands refer to the digests, so neither a changed workbook nor a new filename supplies business data. The immutable archives retain each original record. The review receipt highlights selected disagreements and controls.
- Scores, allowances, targets and actuals are compared at six decimal places with half-up rounding. A missing value cannot match a zero. Keys, labels, states, rating levels, flags, line weights and counts use exact comparisons. Raw source values are retained separately from display values.

## How the two methods differ

| Sample | Expected result | Application result |
|---|---|---|
| CEO Q2 dashboard, highlight and line sum | 3.20, 3.30 and 2.44 respectively | All three retained. The line sum uses Agreed only. |
| Q2 training, tracker versus integrated | Self 5, blank Agreed, blank legacy contribution, integrated contribution 0.60 | Matched. No moderation decision inferred. |
| Q2 CEO working score | 5.00 with 57/100 rated points | Matched. The denominator excludes unrated lines. |
| H1 Chair score | 4.20 with 20/103 rated points, contribution 0.84 | Matched. Both signed oversight lines remain in scope. |
| H1 measured subset | 5.00 with 12/103 measured points, no formally verified weight | Matched. The other eight rated points have no actual. |
| Q2 digital impressions | System 3 and Self 5 | Matched. Gap of two triggers review. |
| Q2 alternate impressions | 85 less 90 gives −5 | Matched. Both claims remain separate. |
| Q2 licensing | Signed target 45,000 and register target 40,000 USD | Matched. A target conflict remains open. |
| Blank Q3 and Q4 tracker agreements | No overall contribution | Matched. Future periods remain blank. |

## Sheet-level coverage

The named `struct:` checks in `tests/phase1.py` inspect sheet presence, contents and the corresponding mapping in DATA_MIGRATION.md. That document lists field ranges, intended destinations, acceptance owners and checks. The application test named “All cached formulas in two independent workbooks match historical replay” compares every formula on the following sheets. A zero means the sheet contains statements, source records or settings with no calculated cells. Its structural pass alone makes no claim of complete operational parity.

| Structural check | Owner | Formula results compared | Result |
|---|---|---:|---|
| struct:Summary Dashboard | Evaluator | 0 | Pass |
| struct:CEO Q1 2026 | CEO office | 15 | Pass |
| struct:CEO Q2 2026 | Evaluator | 15 | Pass |
| struct:CEO Q3 2026 | M&E | 15 | Pass |
| struct:CEO Q4 2026 | M&E | 15 | Pass |
| struct:Instructions | M&E | 0 | Pass |
| struct:Guide | M&E | 0 | Pass |
| struct:Dashboard | M&E | 14 | Pass |
| struct:Dept_Gap_Matrix | Department heads | 0 | Pass |
| struct:Measurement_Gaps | Research | 0 | Pass |
| struct:SP_Matrix | M&E | 30 | Pass |
| struct:CEO_Scorecard | Evaluator | 72 | Pass |
| struct:BC_Scorecard | Secretariat | 60 | Pass |
| struct:Quarterly_Return | Data owner and M&E | 8 | Pass |
| struct:Ratings_Log | Evaluator | 360 | Pass |
| struct:Narrative_Log | M&E | 0 | Pass |
| struct:Indicator_Register | M&E | 8 | Pass |
| struct:Contract_Map | Secretariat | 50 | Pass |
| struct:Error_Log | M&E | 0 | Pass |
| struct:Source_Log | Records officer | 0 | Pass |
| struct:Settings | M&E | 0 | Pass |
| struct:Calc | QA | 280 | Pass |
| struct:Q3_Training_Detail | HR | 2 | Pass |
| struct:September_Ministry | Planning | 1 | Pass |

## Boundaries

This replay exercises the historical Q1–Q4, H1, FY and Q2 YTD logic, with eight register rows, seven CEO lines, six Chair lines and 40 rating records. The proposed full-year completeness rule is tested separately. The fixtures are deliberately small. The browser bundle contains only fictional reference data. It is unsuitable for confidential workbooks. Real-file detection, flexible header matching, arbitrary row counts, user-corrected mappings, file quarantine and unrestricted migration are pilot work requiring separate authorisation and a new security review.
