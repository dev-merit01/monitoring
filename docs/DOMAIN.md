# M&E decisions for the fictional demonstration

## Who may decide

This is a demonstration. Historical entries are source statements, working ratings are provisional, and every pack is a draft. The application has no mandate to certify, publish, send external correspondence or alter a signed contract.

| Decision | Accountable participant | Required record |
|---|---|---|
| Report a result | Assigned data owner | Indicator definition, actual or missing reason, unit, period, scope, evidence and revision |
| Endorse or return | Department head | Independent decision on the exact submission version, with the reason for return |
| Assess a claim | Assigned M&E reviewer | Evidence assessment, separate formal sign-off, note, reviewer, date and source version |
| Reconcile conflicting reports | Authorised independent reviewer | Both observations, original accepted result, reason, selected source, decision and dependent ratings requiring new review |
| Change a benchmark | Independent target approver for that framework | Request, comparison, decision reference and effective date. Flag requests after results exist. Amendments to signed contracts require the contract authority. |
| Rate performance | Evaluated executive, assigned consultant, then designated moderator | Three independent entries in sequence. Agreement needs a moderation decision and reason. Delegation does not erase prior participation. |
| Resolve a Board matter | Originating authority or its recorded delegate | Meeting and minute, expectation, accountable actions, each independent verification, then an explicit closure decision |
| Prepare a draft | M&E manager | Immutable candidate version with cutoff, input revisions, rules, comments, evidence, exceptions and audience |

The Chair’s self-rating, Secretariat’s record keeping, evaluator’s judgement and publisher’s authority are separate functions. A technical administrator has no business approval power by default. The client must name approvers and exception authorities before live use.

## Meaning of a result

- Match by organisation, definition, unit, population, reporting basis, observation window and period. A shared observation can serve several signed lines. Keep every line’s own contract version, benchmark, weight and rating.
- Reported, measured, complete, assessed, formally verified, rated and released are distinct facts. A numeric zero counts as measured. A missing survey, proxy or narrative must never generate a numerical actual by assumption. Preserve a source rating even if measurement is absent.
- Evidence assessment describes the support for a particular claim. Formal verification requires a separate decision. “Verified” in the assessment alone contributes no formally verified weight. Reassessing Q3 cannot change the H1 record.
- A sum uses disjoint flows. A closing level uses Latest. Never sum cumulative or overlapping amounts. Keep supplemental monthly claims separate from quarter totals. Count programmes, attendances and distinct people separately. Unknown headcount stays unknown.
- Use the due calendar and effective ownership for reminders. Exclude future observations and approved exemptions from due counts. Route ambiguous ownership to M&E. Do not escalate the Chair’s matters to the CEO office by default.
- A Board resolution can have several actions. An overdue action remains open until independently verified. A deferral records authority, decision, reason and previous and revised dates. Carry unresolved matters across reporting cycles.

## Calculation decisions

| Question | Historical replay | Proposed demonstration workflow |
|---|---|---|
| Source of the score | CEO tracker uses Agreed only. Integrated replay takes the first present in Agreed, Consultant, Self, System order. Keep all source totals. | Show the same working order and basis. Only a recorded decision confers agreement. An absolute Self versus System gap of at least two requires review. |
| Benchmark | Integrated system ratings use register milestones. | Use each framework’s applicable target. Display an unresolved difference and block certification. No imposed reweighting or averaging. |
| Completeness | H1 and YTD require all targeted Sum quarters or the Latest closing value. FY checks for Q4 and can fall back to phased targets. | For FY require an approved annual target and all due flows, or documented full-period reconciliation. A missing closing level remains stale. |
| Allowable variance (ALV) | Explicit annual allowance, including zero. If absent, use 10% of the absolute annual target or zero when unavailable. For Sum multiply by quarters in scope divided by four. Latest uses the full allowance. | Record whether the allowance is absolute, relative or in percentage points. Keep unapproved parameters visibly proposed. Missing policy requires review. |
| Scope of rates | Reporting covers complete targeted indicators over targeted indicators. | Reporting covers complete due indicators over due indicators. On track covers Achieved and Within ALV over complete targeted indicators. Never divide by zero. |

Use unrounded decimal comparisons. Display rounded half up. Test six-decimal equality against the independent reference sheets. A score is the sum of weight times selected rating divided by rated weight. A line contribution divides by 100 instead. Rated, measured and verified coverage each use all mapped weight in the same scope. The measured-only score includes rated lines with numeric actuals. Do not average section averages. Show “Not rated” when no weight is rated. Show unavailable ratios as a dash with a reason.

## Hand-worked acceptance cases

These are test expectations, independent of the implementation. They are fictional and do not establish policy.

| Inputs | Expected result |
|---|---|
| Higher, target 100, ALV 10, actuals −1, 0, 89, 90, 100, 110, 130 | Historical ratings 1, 1, 2, 3, 4, 5, 6. Validate negative inputs against indicator-specific constraints before entry. |
| Lower, same target and allowance, actuals 111, 110, 100, 90, 70, 0 | 2, 3, 4, 5, 6, 6. A favourable zero qualifies. |
| Zero target, ALV 2, actuals −1, 0, 1, 3 | Higher gives 2, 4, 4, 4. Lower gives 4, 4, 3, 2. No ratio. |
| Higher, target 100, ALV 0, actual 99.9999999 | Rating 2, even if the displayed actual rounds to 100. |
| Self 5, System 3, weight 12, blank Consultant and Agreed | Blank tracker contribution. Integrated contribution 0.60, basis Self, review required. |
| Mapped weight 103, weights 12 and 8 rated 5 and 3. Only the first is measured, sign-off pending. | Contribution 0.84, score 4.200000, rated fraction 20/103, measured fraction 12/103, measured-only score 5.000000, formally verified fraction 0/103. |
| Sum, annual target 400, four targets of 100, annual ALV 40, results 100, blank, 100, 100 | FY historical target 400, partial actual 300, ALV 40, rating 2. Proposed FY incomplete. Q3 alone has target 100, actual 100, ALV 10 and rating 4. |
| Latest, annual ALV 4, Q1 actual 82, Q2 target 85 and no Q2 observation | H1 may display 82 as stale with its source period. H1 is incomplete and has no system rating. |
| Latest, target 0.70, actual 0.68, allowance 2 percentage points | A 0.02 allowance gives 3. A relative 2% allowance would equal 0.014 and give 2. Record the basis. |
| Three submitted reports, one endorsed revision, a contradictory later source | Keep the prior result and conflicting observations until an adjudication. A correction must preserve earlier snapshots and reopen affected decisions. |

## Policy still required for live use

Verify the rating bands, ALV basis, negative and bounded measures, survey exemptions, rules for changing approved targets, authority for unmeasured ratings, year-end reconciliation and exceptions. Confirm which historical totals were approved using dated moderation records. Time of receipt, a file name and a copied rating are insufficient proof.

## Calculation interface for the demonstration

The phase 3 package at `packages/rules/index.ts` exposes the following contract. Every numeric business input is a decimal string except ratings and quarter indices, which are small integers. Use null to preserve missing values. Never pre-round values or pass percentages as display text. Coverage fields return fractions. Keep indicator IDs, sources, versions and resolved authorities alongside inputs in the calling domain module.

```ts
type Value = string | null
type Rating = 1 | 2 | 3 | 4 | 5 | 6
type Direction = 'Higher' | 'Lower'
type Period = 'Q1' | 'Q2' | 'Q3' | 'Q4' | 'H1' | 'FY' | 'YTD'
type Mode = 'historical' | 'proposed'
interface Series {
  targets: readonly Value[]  // four slots for Q1 to Q4
  actuals: readonly Value[]  // four slots for Q1 to Q4
  annual: Value
  alv: Value                // annual absolute allowance in the same unit as the results
  aggregation: 'Sum' | 'Latest'
  direction: Direction
  period: Period
  through?: 1 | 2 | 3 | 4  // required for YTD
  reconciledFY?: { actual: string; approvalRef: string } // independently approved Sum in proposed FY only
  mode?: Mode              // defaults to proposed
  due?: readonly boolean[] // one per quarter. Proposed mode defaults to targeted quarters.
}
interface PeriodResult {
  actual: Value
  target: Value
  alv: string
  complete: boolean
  stale: boolean
  observedQuarter: 1 | 2 | 3 | 4 | null // Latest only
  system: Rating | null
  status: 'Achieved' | 'Within ALV' | 'Off-track' | 'Incomplete' | 'Not reported' | 'No target'
}
interface Ratings {
  system?: Rating | null
  self?: Rating | null
  consultant?: Rating | null
  agreed?: Rating | null
}
interface Selection {
  rating: Rating | null
  basis: 'Agreed' | 'Consultant' | 'Self' | 'System' | 'Not rated'
  review: boolean
  contribution: Value
}
interface Weighted {
  weight: string
  rating: Rating | null
  measured: boolean
  verified: boolean // formal sign-off only
  complete?: boolean
}
interface Summary {
  score: Value
  contribution: string
  totalWeight: string
  ratedWeight: string
  measuredWeight: string
  verifiedWeight: string
  completeWeight: string
  coverage: Value
  measuredCoverage: Value
  verifiedCoverage: Value
  measuredScore: Value
  verifiedScore: Value
  completeScore: Value
  completeCoverage: Value
}
declare function rate(actual: Value, target: Value, alv: string, direction: Direction): Rating | null
declare function period(input: Series): PeriodResult
declare function select(ratings: Ratings, weight: string, method?: 'integrated' | 'tracker'): Selection
declare function basisLabel(basis: Selection['basis']): string // System is displayed as System (provisional)
declare function score(lines: readonly Weighted[]): Summary
declare function display(value: Value, digits?: number): string // default 2 places, null as em dash
declare function percent(value: Value, digits?: number): string // fraction to percentage text
```

Quarterly rating uses that single quarter. YTD needs an explicit closing quarter. For H1, FY and YTD with Latest, retain the previous observation and its quarter as stale if the closing value is missing. No stale value earns a system rating. The period status describes measurement. A separate calendar controls whether the measure is due.

Pass a reconciliation only after separately checking approval, comparability and period scope. Reject an unreferenced override. A zero mapped weight yields null coverage. Coverage over measured and formally verified weight is independent of rating presence. Scores over each subset require ratings.

For the shared training example OP1.6, four targets of 10, annual target 40 and ALV 4 give quarter ALV 1. Results of 8 in Q1 and 12 in Q2 yield system ratings 2 and 5. H1 actual 20 equals its target for system rating 4. The Board’s independent Self rating 5 has the working basis Self.
