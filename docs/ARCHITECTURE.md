# Meridian for Demo Broadcasting Corporation

## Responsibilities

The demo is a modular monolith with a separately invokable scheduler. All clients consume the same JSON command contract. The presentation layer requests a new actor projection after each successful command. A failed or stale command never edits a projected result. A tenant-scoped transaction serialises changes, checks the actor and expected revision, appends the audit link and returns a fresh view. A department cannot drill into another department’s results. Actor switches are a presenter privilege, separate from the permissions on each command.

| Module | Responsibility | What cannot cross the boundary |
|---|---|---|
| apps/web | Next.js App Router, React screens, browser rehearsal entry | No database connections, policy overrides or secrets |
| packages/ui | Shell, forms, modal focus, responsive design tokens, keyboard navigation and status labels | No domain mutation or hard-coded totals |
| apps/api | NestJS sessions, credential checks, tenant and actor resolution, input size, revision preconditions and HTTP | No report-specific calculations |
| packages/db | SQL migration, transactional revisions, integrity and tenancy | No business approval or trust in client tenant IDs |
| packages/shared | Commands, read projections, identities, typed records, validation, import references and version lifecycle | No direct SQL, network, vendor email or authority from the browser |
| packages/rules | Deterministic period, rating and weighted scoring functions | No storage, clock or binary floating point for scoring |
| apps/worker | Due work, secure captured correspondence and idempotent scheduling through the same transaction path | No additional approval rights, secrets in output or external recipients |

## Request contract

Use a same-origin gateway with a private API service. POST /api/login accepts the presenter password and time-based code. POST /api/logout revokes it. GET /api/state returns the actor’s projection with revision and effective actor ID. POST /api/switch accepts a fictional persona key. POST /api/command accepts the expected actor, expected integer revision and a closed command object. Never round-trip the writable database document from the UI. Explicitly reject stale versions.

The browser rehearsal deliberately bypasses web authentication, storage guarantees and row-level security. It is restricted to a local trusted presenter and the same closed fixture content. It must state its limits on screen. Keep it disconnected from the service. Neither version accepts ordinary company files or releases an official score.

## Data lifecycle

Each year owns definitions and mappings with stable IDs. Period records are keyed by indicator and quarter. Versioned submissions and accepted facts are distinct. A rejected or competing source cannot silently erase an earlier accepted observation. Ratings are per contract reference and period. Exceptions, target changes and moderation carry their decision references. A current state projection can be rebuilt from stored business revisions. One resolution references a meeting and several actions. Frozen drafts own copies of the inputs and displayed conclusions at the cutoff. Prior snapshots are never a query of latest values.

The local workspace uses a single writer per organisation. Large-tenant partitioning, separate relational read models, per-row department policies and job brokers need a measured workload and are pilot migration work. Keep domain functions independent of the storage adapter. No networked service is needed to demonstrate a reminder. A service notification is a scoped entry in the test mailbox.
