# Decisions and release boundaries

The sponsor requested the v3 demonstration only. The team works on the five demo steps from section 11. Each stage requires QA, security and M&E review before dependent implementation starts. Each phase has its own entry below and in GATES.md. Reviewers are software agents acting as disciplines, without corporate authority. No approval here has legal or corporate effect.

## 1. Authority and examples

- **01 • Which source governs?** The workbooks use different denominators and precedence. Use separate historical and integrated replays, a provisional calculation and no approved publication. See DOMAIN.md for the authority matrix, proposed rules, edge cases and independent examples. A conflict cannot become an approved result by import order.
- **02 • Data boundary.** Use Demo Broadcasting Corporation, invented people, fictional figures and an allowlist of two reference files. No original files, real names, financial records or internal review inside the package. The fixtures cover all sheet families with representative lines, not the original organisations or full row counts.
- **03 • Reporting scope.** Q1 is the prior closed reference, Q2 the working quarter, Q3 the next cycle. Use H1 for the Board, annual survey exceptions and signed line weights of 103 in aggregate. The phase 1 discrepancy set covers incompatible totals, missing agreements, mismatched units, changing denominators and claims without evidence. See DATA_MIGRATION.md for source locations and reconciliation.
- **04 • Local delivery.** No external deployment or mail is authorised. The local service is authoritative for tests. A separate single-file rehearsal uses the same typed calculation and business functions. It is labelled as browser-only and has no security boundary. No credential from the service is embedded.
- **05 • Staffing.** Split the Chair and Secretariat. Separate the evaluated executive, consultant, moderator, verifier, target reviewer and preparer. Use an explicitly enabled local presenter switching among fictional identities, recorded separately from business actors. The demo never grants real release authority.
- **06 • Review scope.** Acceptance means a working demonstration with controlled records and output. Live import, corporate identity, external storage, full correspondence, other export formats, independent audit anchoring and production testing remain pilot work. No unauthorised production use or automatic continuation past the demo.

## Planned engineering decisions for review

The web application will call the same command interface used by the portable rehearsal. The NestJS API is the authority for sessions, selection of tenant and actor, scope, validation and concurrency. A Postgres transaction will apply a revision, preserve history and append an audit link. Use PGlite for a local single-process installation when Docker is unavailable. The worker handles due events from durable state with a deduplication key, supporting local invocation and a separately scheduled container. Keep approved credentials, production connectors and real personal data out of both modes. No original source workbook can be chosen for live ingestion.

**07. Reference defect corrected.** In the first synthetic workbook, the scorecard and Strategic Plan placed pending decision text in an evidence-assessment field. M&E challenged the label. The generator now projects the quarter’s assessment and explicitly leaves the half-year assessment absent. Historical data and the proposed verification decision remain independent. The fixture totals in this demonstration are invented. They cannot be interpreted as broadcaster results.

### Phase 2. Foundations

- **08. Access checks.** Scope PostgreSQL rows to tenant under a constrained transaction role. Apply department and record permissions inside the shared service. Strict session and command preconditions protect writes. Server boot requires explicit demo flags and a dedicated configuration. The local enrolment command alone reveals the generated credentials to the presenter. Tests use separate disposable credentials. The TOTP seed and generated passphrase in a private local file are a demonstration concession.
- **09. Storage and scale.** The demo uses a SQL migration and tenant revision history shared by PGlite and pg. A single revision serialises the small sample. Production will require relational projections, department database policies and operational checkpoints. Keep the worker transport separate from eligibility and use a durable local mailbox rather than an external sender.
- **10. Review corrections.** Changed note visibility copy after M&E review, restricted database selection to DEMO_DATABASE_URL and removed implicit credential enrolment after security review. Fixed the Next.js font path, test environment types and one-time-code replay checks. Standardised successful command status on HTTP 200. Validated the service and browser rehearsal separately. Storybook is for development only.

### Phase 3

- **11. Public fixtures.** The browser includes two fully fictional XLSX packages. Anyone with the demo file can inspect these immutable references. Require an exact digest pair before parsing. A manager stages and confirms a content-addressed historical receipt. The originals plus source addresses retain historical values and formula text. Repeating a commit cannot duplicate observations. The working register is separately seeded from the integrated workbook with scripts/registry.py. A historical receipt can never silently rewrite it. Private or general XLSX ingestion needs the pilot quarantine service.
- **12. Conflicting authority.** An Excel conflict can be a correctly reproduced inconsistency. Preserve those as findings. Stop an import on any unexplained reproduction difference. Retain source-specific weighting and missing-value rules. Annual working milestones, signed benchmarks and forecasts have separate meanings. Preserve both occurrences of a repeated contractual line and flag the excess total.
- **13. Target changes.** Fictional assignment puts the M&E Officer in charge of requesting a quarter amendment and the M&E Manager in charge of deciding with an explicit reference. Preserve both values, original system impact, effective period and date recorded. Reject Q1 editing and version conflicts. Q2 is retrospective. Working amendments never alter signed terms. A production identity must represent the actual person across all appointments.

## Phase 4 · Reporting cycle

- Recovered from 5e6ab9f. The checkpoint referenced four absent screens and an unfinished overview. Shared reducers remain authoritative in both the API and fictional browser rehearsal. The service checks presenter sessions and actor scope. The offline edition is a rehearsal only.
- A resolved conflict keeps its revision and receives a new verification assignment. While disputed, use the case deadline. A changed milestone retires affected sign-offs and dependent assessments. Keep workbook values immutable and expose superseded decisions in history.
- Require separate people for evaluation and closure across role changes. Pending assessment is distinct from formal sign-off. A verified quarter cannot verify a half year. Keep 103 mapped points visible against the stated 100.
- Results filters apply to the indicator panel. The fixed Q2 and H1 scorecards keep their own denominator. Executives see accepted returns and the verification deadline because unresolved submissions are outside their projection. Counts concern visible data only.
- Demo shortcuts include synthetic evidence references, prefilled training inputs, unsaved in-memory edits, a local mailbox and a simulated calendar. The pilot needs secure document handling, real acting appointments, policy approval, complete period selection, provider integration and operational load testing.

## Phase 5 · Frozen internal drafts

- A freeze command accepts no supplied report data. The shared engine builds internal sections from the authoritative revision, using the scenario date as cutoff and the actual freeze instant as generation metadata. Freeze before and after a change to compare. Earlier rows remain unchanged. Storage uses the existing versioned demo state and needs separate snapshot storage and retention limits for the pilot.
- Drafts deliberately preserve contradictions. An unresolved issue blocks authoritative use but can appear in a draft. A historical evidence label on a contract line is separate from an annual survey's due status in the plan.
- Only the manager can freeze. The manager and internal auditor may read drafts. The access event records an export request, without proof of file receipt. Preview is part of the scoped read. No release, signature, distribution or third-party sharing is provided.
- The demonstration uses deterministic pdf-lib rendering with the pinned package and Helvetica. Unsupported characters may render as question marks. Archive original bytes, renderer and template versions before a pilot. Add multilingual fonts, accessible tagged export, server-mediated authorisation and audit, partitioned packs, PPTX and Excel exports before external use.

## Configurable platform rebuild, step 1

The new build starts from the frozen-drafts baseline. Its first business module is Matters Arising. Existing performance screens are reference implementations. The new shell will show the seven later modules as short, permission-aware placeholders. Each step is reviewed independently.

Reuse the transaction and tenant isolation layer. The starter pack will supply labels, workflow states and the closing authority. Historical matters will keep their governing configuration version. A business administrator can change policy through audited versions. Authentication, tenant boundaries and audit integrity remain platform responsibilities.

The first visual review will use the register, one selected matter and its evidence checklist. The decisive interaction is whether a Chair can see what blocks closure without leaving the register.

### First module integration

The application opens on the permitted Matters Arising register. Administration opens the Configuration Studio. The shell reads its planned modules from the module catalogue. Ctrl K searches only the actor’s projected records. The Board’s meeting snapshot and export functions belong to this module.

The sponsor requested each increment be pushed to dev-merit01/monitoring. Continue on the rebuild branch used by pull request 1, verify the remote commit and share that reference in handoffs. Keep personal configuration and real source documents out of the repository.
