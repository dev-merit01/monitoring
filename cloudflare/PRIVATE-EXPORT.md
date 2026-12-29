# Private export and Cloudflare rehearsal

Use a trusted laptop with encrypted storage and Bash (macOS, Linux or WSL), Node 24, pnpm, Git, Railway CLI, and OpenSSH. Keep all migration data outside the repository. The roster file includes the existing six-digit authenticator enrolments. Never send it to chat, attach it to a pull request or upload it as a CI artifact.

## Capture the Railway demo

1. In the Railway production M&E service **zbc-management-demo**, confirm its existing volume is mounted at `/data`. Deploy the reviewed code from PR #32 to **that same service with its existing volume and variables**. The source snapshot feature is inactive by default. Set the service variable `ZBC_PRIVATE_EXPORT=1` and deploy the change. Keep the current demo free of edits until reconciliation.
2. At API startup the process that owns the existing PGlite database takes a consistent backup before accepting requests. It writes the backup, roster import and transfer checksums under `/data/zbc-private-export/snapshot`. Look for “Private migration snapshot ready on the mounted volume.” A completed snapshot is reused on restart. An incomplete attempt is discarded. An error or a missing workspace head is a reason to stop and inspect the source. Do not initialize a replacement database.
3. From your local checkout, fetch the migration branch and install its locked root dependencies. Then run the following in the same Bash session. The first SSH connection may prompt to register your local public SSH key with Railway.

```bash
git fetch origin migration/cloudflare-offline-export
git switch migration/cloudflare-offline-export
pnpm install --frozen-lockfile
railway login
rw_project=58c08348-3388-4dca-a77f-75747159d15f
rw_env=e6e666ee-cfde-4f38-b193-450f7db165b0
rw_service=babdcd7e-3040-40f9-bbd2-843c4c1802cf
railway ssh -p "$rw_project" -e "$rw_env" -s "$rw_service" -- ls -l /data/zbc-private-export/snapshot
railway ssh config -p "$rw_project" -e "$rw_env" -s "$rw_service" --alias zbc-me-source
umask 077
private_dir=$(mktemp -d "$HOME/zbc-me-private.XXXXXXXX")
scp -r zbc-me-source:/data/zbc-private-export/snapshot "$private_dir/"
(cd "$private_dir/snapshot" && shasum -a 256 -c SHA256SUMS)
```

On Linux with GNU tools, `sha256sum -c SHA256SUMS` also works. Stop unless both files match. Turn off the Railway export flag after retrieval. Keep the private snapshot until destination checks and recovery have been verified.

## Prepare the D1 import privately

```bash
node scripts/export-cloudflare.mjs "$private_dir/snapshot/source.tar.gz" "$private_dir/rows"
node cloudflare/prepare-d1.mjs "$private_dir/rows" "$private_dir/workspace.sql"
node cloudflare/check-export.mjs "$private_dir/rows" "$private_dir/snapshot/accounts.sql"
```

The checks cover the audit chain, document bytes, current PRJ-0001 title, presence of referenced attachments, and roster count. Zero evidence or returns is meaningful if the source has none. Only the printed counts and revision are suitable for a progress report.

## Load a fresh destination and verify

Authorize Wrangler in the intended Cloudflare Free account. Create an **empty** D1 database named `zbc-me-workspace` and bind it as `DB` in the Worker. Pin the actual database ID in the Wrangler configuration before deployment. Confirm the account, database name and ID in the dashboard. Run from the checkout root:

```bash
npx wrangler d1 execute zbc-me-workspace --config cloudflare/wrangler.jsonc --remote --file "$private_dir/workspace.sql"
npx wrangler d1 execute zbc-me-workspace --config cloudflare/wrangler.jsonc --remote --file "$private_dir/snapshot/accounts.sql"
npx wrangler d1 execute zbc-me-workspace --config cloudflare/wrangler.jsonc --remote --command "SELECT revision,digest FROM workspace_head WHERE tenant='demo-broadcasting'; SELECT count(*) AS accounts FROM roster_account; SELECT count(*) AS originals FROM document WHERE tenant='demo-broadcasting';"
```

Stop if an import fails. Inspect the destination and retry against a fresh empty database after fixing the cause. The scripts never reset an existing database. Match the destination revision, digest, original count and account count with the private report **before** creating test records.

For Git-connected Workers Builds use the repository root, this PR's reviewed branch, and deploy command `npx wrangler deploy --config cloudflare/wrangler.jsonc`. The Wrangler build bundles the existing React workspace with the authenticated remote transport. The original Railway frontend and start command continue to work.

On the Worker URL verify a manager and a departmental account using their enrolled six-digit codes, confirm distinct workspaces, inspect studio b and compare a downloaded evidence file to its source digest. Upload searchable minutes as Secretariat, confirm the extracted text and download the original. Submit a departmental return with evidence, verify it as an authorized reviewer and check the attachment. Confirm an unrelated account cannot download restricted evidence. Record results on desktop and mobile. Keep Railway until all checks pass.
