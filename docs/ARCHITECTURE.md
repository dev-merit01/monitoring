# Application architecture

ZBC M&E Hub uses a Next.js frontend, a NestJS API gateway and a Python departmental reporting backend. A Next.js client and a single-file rehearsal render the same Matters Arising screens. The authenticated service runs NestJS with database-backed state. For departmental commands the gateway validates the session and payload, then invokes apps/api/department_returns.py inside the revision-checked transaction. Python authorizes the transition and constructs the request, reviewed submission or frozen report. Exceptions roll back the write. The offline rehearsal runs a TypeScript implementation against fictional local data.

| Component | Responsibility |
|---|---|
| `apps/web` | Register, Board workflow, assignments, meeting exports, Configuration Studio, navigation and role-scoped search |
| `packages/ui` | Accessible fields, panels, dialogs, buttons and style tokens |
| `modules/catalog` and `packages/platform` | Validated module manifests and ordered navigation |
| `modules/matters` | Board command handlers, closure and verification rules, starter packs, custom-field validation, published configuration versions, meeting snapshots and export rendering |
| `packages/shared` | Command routing, state migration and projections, identities and Board reminder scheduling |
| `apps/api` | Session/MFA checks, same-origin access, request validation and revision preconditions |
| `packages/db` | Tenant isolation, migrations, transactions, version history and digest verification |
| `apps/worker` | Replay-safe scheduled dispatch for due work |

A write carries the expected revision, effective actor and command. The API resolves the session, checks the actor, uses a constrained database role and locks the current tenant revision. Domain checks run against current data. The transaction appends the resulting state and audit digest atomically. The caller receives the updated projection. A competing writer receives a conflict and refreshes before retrying.

A resolution belongs to an originating body and meeting. Each action has an accountable owner, current and original due dates, means of verification and history. Verification and closure are separate recorded decisions. Captured meeting packs retain their contents as of capture. Downloads recheck audience access. Configuration versions preserve the register vocabulary and field definitions that governed a record.

The service serialises updates per tenant. The next capacity milestone is a measured workload for larger registers, followed by indexed per-record projections and narrower write locks where needed. See [storage](STORAGE.md) and [decisions](DECISIONS.md).
