# Acceptance plan for the fictional demo

Each phase needs its own evidence of a passing review by QA, security and M&E before the next phase begins. The reviews cover the local demonstration only. The owner of every failing check records the symptom, reproduction, impact, fix and repeat result. An unrun check remains outstanding. A score, permission, confidentiality or state transition discrepancy blocks the affected release.

## Scope and sequence

| Phase | What the reviewer must see | Evidence required |
|---|---|---|
| 1. Reference set | Two independent fictional files, every worksheet and column mapped, recorded policy choices, authority matrix, discrepancy cases, independent expected results | Run `python3 tests/phase1.py` at the project root. Record the workbook identities, worksheet counts and arithmetic assertions. No live data or external files. |
| 2. Foundations | Save and retrieve a scoped record, reject access outside the role or tenant, survive a restart, verify the audit link and refuse concurrent stale writes | Database and API checks with distinct actors, reset and repeat seed, production-mode refusal and a keyboard review of login and the application shell. |
| 3. Inputs and calculation | Stage both workbooks without running supplied formulas. Retain original values, source locations and conflicts. Compare rule outputs with independent references. | Import and replay checks, boundary and property tests, section totals and coverage, measured subsets, flags, a blank annual target and prior versions. |
| 4. Reporting and accountability | Complete the workflow using different people. Deny invalid transitions. Check both scorecards, shared results, tasks, reminders, conflicting evidence and Board actions. | Exercise the real state store and test mailbox. Compare records before and after denied changes. Follow a task from assignment through closure and repeat scheduled events. |
| 5. Demonstration release | Generate a frozen draft, amend the source, create a new version, confirm the original remains intact, run the complete demonstration from a clean state | Automated browser run, role-specific download checks, independently inspected PDF, accessible interaction review at 1440, 1024 and 390 px and recorded limits. |
| Pilot and production | Controlled live migration, additional exports and distribution, retention, recovery, application security and performance objectives | Separate authorisation, an accepted parallel cycle, a restore rehearsal and measured workload and device results. Demo acceptance cannot clear these checks. |

## Independent expectations

Use decimal strings and exact fractions for the comparison data. Check computed decimal values rounded half up to six places. Compare states, line keys, periods, dates, counts and authorisation outcomes exactly. A fractional rate and its displayed percentage are distinct units. A blank cell and a zero value are distinct inputs. Check both the numerator and the denominator before comparing any percentage. No production calculation function can generate its own expected answer.

| Case | Acceptance criterion |
|---|---|
| Different totals | Preserve both conflicting statements and independently reconstruct the line total. Do not grant approval to a saved value. |
| Missing agreement | With Self 5 and no Agreed, the tracker contribution is blank. In the integrated view the provisional result is 5 from Self. Verify Consultant and Agreed precedence separately. |
| Thresholds | With target 100 and allowance 10, Higher values 0, 89, 90, 100, 110, 130 yield 1 to 6. Lower values 111, 110, 100, 90, 70 yield 2 to 6. Include zero, negative, missing and exact decimal edges. |
| Time windows | For a missing due Q2 and reported Q4 flow, distinguish historical FY from the complete-year rule. An absent Latest closing value stays incomplete. An annual measure generates no premature request. |
| Shared results | One scoped accepted value can supply several mapped lines. Preserve all signed weights. A repeated import is idempotent and an unauthorised benchmark change is denied. |
| Coverage | Weighted lines 12 × 5 and 8 × 3 produce a contribution of 0.84 and a score of 4.20. Of 103 points, 20 have ratings and only 12 have an actual when the second one is missing. The measured score is 5.00. No rated weight means no score. |
| Evidence | Verified assessment with Pending sign-off is not formally verified. Self and System differing by exactly two trigger review. Revising a period cannot rewrite an earlier period or leave affected approvals current. |
| Conflicts | Hold competing source values, distinguish programmes and attendance, reject inconsistent units and unapproved cumulative deltas. Keep the missing benchmark blank. |
| Authority | A second role held by the same person cannot bypass independent review. Check cross-organisation, cross-department, object scope and expired delegation through the API. |
| Time and mail | Use a holiday and clock transition. Inspect recipient, date and count. Repeat the job, defer one item, complete another and confirm no stale mail. A single-use reply cannot be replayed. |
| Board | Verify one action and return a second. Carry the resolution to the next meeting. Require independent proof and the final authorised decision to close. |
| Snapshot | Retain source, evidence, rules, decision and version. After correction compare the contents and digest of the original before and after. Confirm inaccessible records do not appear in exports. |

## Review record

Capture the command, date, environment, count and outcome for each run. Keep app-level results separate from reference checks. Evaluate actual screens with keyboard and visible focus, including navigation, labels, status text, validation and screen-reader alternatives. Automated scans supplement manual review. Retain synthetic inputs only. All operating limits and deferred capabilities belong in the roadmap.

### Phase 1 result, 12 December 2026 in Harare

QA accepted the fictional reference set. The command `RECALCULATE_FIXTURES=1 python3 tests/phase1.py` passed 36 of 36 tests in the Linux workspace. This includes the 24 named sheet checks in DATA_MIGRATION.md, all 48 indicator-period combinations and all 40 rating records. LibreOffice saved disposable copies and the test compared 60 CEO and 885 integrated formula results with their stored references. The initial XML reader treated a Boolean encoded as 1 or 0 as text. Normalising the Boolean encoding fixed the comparison. The final combined run found no discrepancies. Without the environment flag, the command runs the 35 checks that require only Python and skips the LibreOffice comparison.

The Q2 tracker contribution was 2.44 against two different historical statements. The integrated Q2 CEO score was 5.00 with 57 of 100 rated points. The H1 Chair score was 4.20 with 20 of 103 rated points. These conclusions apply to the fixed fictional test set. No application score or workflow is certified by this run.

| Reference | SHA-256 |
|---|---|
| ceo.xlsx | `d129fb41160ddee90ccdc081d8f61f77e6d3daf568337dc4290fb2d4931a7f3f` |
| integrated.xlsx | `d9864081d83e107b2d2c8fde568e867ba8060ae2ceabdcb61ff0af584a8fedac` |

### Browser smoke test procedure

Use the isolated fictional test database and an installed Playwright Chromium browser. Point `BASE_URL` at the local web origin or accept the default `http://localhost:3000`. Supply the local presenter credentials through `DEMO_PASSWORD` and `DEMO_TOTP_SECRET` in the test environment. A time-based code already consumed in the current slot cannot be reused. Set `SHOTS` to a private scratch directory for screen captures and `CHROMIUM_PATH` only for a specific local Chromium executable.

Run `node --import tsx tests/browser.ts` against the running service. It signs in, creates a synthetic HR observation, checks its absence from Finance, checks its presence for M&E, verifies persistence on refresh, checks mobile focus return and signs out. It checks page overflow and automated accessibility rules. Manual checks reported by the scanner remain separate.

Set `REHEARSAL_PATH` to the standalone HTML file for a second run without service credentials. Browser storage must be available to test persistence across refreshes. This rehearsal verifies the presentation and local workflow only. It cannot establish server-side security, tenancy or reliable storage. The script runs against an existing build and never starts a web server.

### Phase 2 result, 12 December 2026 in Harare

QA accepted the local foundation on Linux with Node 24.24.0. The Next production build and strict TypeScript check passed after the API tests specified their test environment. The four combined tests in `tests/access.test.ts` and `tests/api.test.ts` passed, including tenant isolation in PGlite, stale revision rejection, persistence on restart, audit tampering detection, authentication, replay and expiry.

The service and standalone Playwright runs both passed. HR created a note, Finance could not see it, M&E saw it once and it remained after refresh. The service also passed presenter sign-in with a fresh code and sign-out. Initial readiness requests failed while the API started. The readiness retry succeeded.

The automated accessibility scan found zero violations in eight service views and five rehearsal views across desktop, tablet and mobile sizes. A mobile navigation check for focus on hidden elements needs manual review. The Escape key returned focus to the menu button in each run. These checks cover the foundation screens only. They do not certify full accessibility, external PostgreSQL, hosted CI or production operation.

### Phase 3 result, 12 December 2026 in Harare

QA accepted the controlled fictional import, indicator register and rules. Strict type checking passed. The team ran 26 tests, including the three API tests. A second pass of 26 tests excluded the three API tests and added the independent grid in `tests/oracle.test.ts`. Both runs passed. Run `node --import tsx --test tests/oracle.test.ts` to reproduce 2,401 rating-source combinations, 99,470 rating comparisons using integer inequalities and 96 cases distinguishing missing actuals from measured zeroes. The import matched all 1,205 expected comparisons, including 945 formula references across 24 worksheets. See PARITY_REPORT.md.

QA identified a need to record when a requested target change applies and its effect on an existing rating. The corrected test confirmed a retrospective Q2 milestone change from 10 to 15 would move the provisional system rating from 5 to 2. The approved change preserved the signed terms and earlier version. A later Q3 request could not use the old approval version.

With a fresh test database run `PHASE3=1 node scripts/check-service.mjs`. For the standalone rehearsal run `PHASE3=1 REHEARSAL_PATH=dist/Meridian_Demo.html node --import tsx tests/browser.ts`. Both passed the incomplete workbook rejection, exact file match, independent SHA-256 comparison with the downloaded receipt, read-only audit view and independent Q3 request and decision. The tests checked Tab and Shift+Tab containment in the menu and two drawers. The scans found no automated violations in 17 service views and 14 rehearsal views. Manual colour contrast and hidden-focus checks remain necessary. The file checks accept the two approved fictional inputs only.

Design reviewed the mobile table correction and sampled eight text colours against their backgrounds. Those contrast ratios ranged from 4.68 to 9.75. This sample and the keyboard checks cover the tested views. Full assistive technology testing remains open.
