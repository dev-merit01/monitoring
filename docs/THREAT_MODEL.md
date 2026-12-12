# Threat model

The authenticated service is a local demonstration for an authorised presenter using fictional records. The downloadable rehearsal permits fictional role switching and stores data on a trusted device. Use the authenticated service to exercise server-enforced authorisation.

| Risk | Applied control | Pilot requirement |
|---|---|---|
| Credential or session theft | Generated local presenter password, TOTP, opaque session cookies, expiry, replay checks and request throttling | Named accounts, SSO, TLS and managed secrets |
| Cross-tenant or committee disclosure | Forced tenant row policies, scoped state projections, committee record checks and meeting-pack access checks | Independent tenancy review and a permission matrix for real memberships |
| Horizontal or vertical privilege escalation | Strict command shapes, server-side actor and authority checks, independent evidence verification and separate Chair closure | Provisioning, revocation, delegation and step-up approval policy |
| Concurrent or tampered records | Expected revision, transactional writes, append-only audit history for the runtime role and chained digests | Separate operational credentials, an external checkpoint and restore rehearsal |
| Mistaken or malicious administrator | Configuration Admin authority, version checks, validated fields and recorded publication or restoration | Two-person approval for sensitive changes, policy validation and export signing |
| Disclosure through evidence or notifications | Synthetic evidence references and captured local notifications, with access-checked business records | Private object storage, quarantined uploads, malware checks and controlled delivery providers |
| Supply-chain compromise | Frozen lockfile, dependency auditing and CI security scans | Monitor findings, remediate affected dependencies and review deployment provenance |

Apply input size limits, constrained values and audience checks to new commands and exports. Test negative cases directly against application and service boundaries. ASVS Level 2 is a verification target for future live operation. An organisational review of data minimisation, retention, legal hold and deletion is due before use with real people or documents.
