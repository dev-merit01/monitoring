# Local service design and limits

The authenticated service persists business revisions in a database. The single-file rehearsal uses the current browser’s local storage.

## Service boundary

The browser reaches the web origin and its same-origin /api proxy. The NestJS service on 127.0.0.1 port 4100 accepts JSON only for state changes. A separate internal container bind is permitted only for a private local Compose network. The web host alone may publish a loopback port. The authoritative runtime requires explicit demo mode, a strong local presenter password and a separate TOTP secret. Production settings cannot host this service. Browser requests use the configured origin. Secrets, source reports, transaction arguments and cookies stay out of logs.

| Method and path | Authorisation | Contract |
|---|---|---|
| GET /api/health | Local service | Readiness without business data |
| POST /api/login | Presenter password and current MFA code | Issue an opaque session cookie. Return the initial scoped projection. |
| POST /api/logout | Session | Revoke the session and expire its cookie. |
| GET /api/state | Session | Return the projection for the current fictional actor, revision and actor ID. |
| POST /api/switch | Authenticated presenter | Choose a named member of the server roster. Log the change, then replace the session's active fictional identity. |
| POST /api/command | Session, same actor, expected revision and business authority | Validate and authorise the named command against the transaction's current data. Save the revision atomically or return a conflict. |

A projection never includes raw history or data outside the effective actor's scope. The client must discard previous views after changing actors. The worker is a service identity, unavailable to interactive selection. A login names the presenter, whereas business decisions record the effective fictional actor. A role switch rehearses distinct people under the control of a single presenter. This arrangement cannot evidence independent human approval.

## Transaction and row policy

For this small demonstration a version contains one tenant's complete working dataset. The HTTP layer cannot nominate a tenant. The service opens a transaction, changes to a constrained role, sets a transaction-local tenant, locks the current tenant head for writes, checks the expected revision and runs a typed business command. Row-level policies restrict every application table to the active tenant and fail closed without tenant context. Nested departments, meetings, resolutions and assignments are authorised by the command and projection layer. Those nested object permissions are not separate database row policies in this demonstration.

Accepted changes append an immutable record carrying a revision, timestamp, presenter, effective actor, action, prior digest, request identifier and resulting data. The digest covers the metadata and complete resulting state using a canonical key order. Prior versions supply the before-image. The service advances the tenant head within the same transaction. The runtime role cannot update or remove history. Repeated commands that produce the same business state must not duplicate versions or dispatches. An independent scan can verify linkage and the current head. This detects inconsistent changes but does not prevent a database owner from rebuilding the entire history.

Use PGlite in a private data directory for one local API process or PostgreSQL over a private Compose network. Both paths use the same versioned SQL. Seed is idempotent and reset is an explicit CLI-only operation restricted to the designated fictional tenant. Database-backed worker dispatch shares the transaction boundary and rechecks eligibility at the current simulated date. Scheduling never governs real session expiration.

## Pilot changes

- Preserve the command and projection interfaces. Split the aggregate into typed tables by organisation, department, meeting, resolution, action, scoped evidence and outbox item. Replace coarse revision checks with per-record compare-and-set and propagate changes inside transactions. Enforce assignment and department policies directly on those rows.
- Separate migration and runtime credentials permanently. The local setup account can create tables and provision the constrained role. This privilege arrangement is unsuitable for a shared environment. Add a protected external audit checkpoint, retention policy and independently tested backup and restoration.
- Replace the presenter switch with named principals and server-resolved memberships, revocation, short-lived delegation and step-up checks. Add TLS and a distributed session and throttling store before adding replicas. Neither API credentials nor a shared browser rehearsal constitutes production identity.
- Benchmark connection limits, lock contention, audit volume and dispatch lag with representative synthetic data before sizing capacity. Full version snapshots are intentionally bounded to a small demo cohort.

### Work Management upgrade and recovery

The Railway demo writes a checkpointed PGlite archive to
`/data/backups/before-work-management.tar.gz` before upgrading an existing
volume. The application creates the two registers and their tenant policies
in one migration transaction. Current project and operational matter rows
are written in the same transaction as their audited revision.

For recovery, stop writes and keep the current volume. Copy the archive to a
separate recovery location. With the repository's pinned PGlite version,
open a new empty directory using `PGlite.create({dataDir, loadDataDir: new Blob([archiveBytes])})`
and close it after loading. Run the service against this recovered directory
in isolation and verify the audit chain, Board register and a sample evidence
download before switching traffic. This archive is on the service volume;
volume-loss recovery requires a separately stored copy.
