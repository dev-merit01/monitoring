# Cloudflare hosting

## Present the fictional board rehearsal

Cloudflare Pages Free can serve the standalone rehearsal. The board can open it on a phone or laptop without extracting a ZIP. A role switch simulates a handoff within that browser. Each device has a separate copy of the fictional data.

For a Git-connected Pages project, select this repository and the desired release branch. Use the repository root, no framework preset, Node 24.24.0 and pnpm 11.25.0 (build variables `NODE_VERSION` and `PNPM_VERSION`). Set the build command to `pnpm build:pages` and the output directory to `dist/cloudflare-pages`. No application secrets are needed. For a restricted presentation, configure access on the intended hostname and preview URLs before sharing them. Search-engine exclusion alone does not restrict access.

To build locally, run `pnpm install --frozen-lockfile` and `pnpm build:pages`. Publish only the generated Pages directory. It contains the rehearsal, response headers and a missing-page response. The rehearsal bundles its assets and keeps network connections disabled. In a clean browser, open the management queue, follow up an outstanding return, switch to its contributor and verify that a reload preserves the rehearsal in that browser.

## Migrate the shared management service

The Railway entry point in Dockerfile.railway starts Next.js and NestJS together. The API depends on Python departmental transitions, document extraction and transactional storage. The Railway deployment mounts /data. Pages serves a browser edition and cannot execute this server. Cloudflare Containers requires Workers Paid. Its local disk is ephemeral, so a container launch alone cannot replace the Railway volume.

Before any cutover:

1. Inventory the live database, file references and evidence binaries. Back up the volume consistently and test a restore into an isolated environment. Reconcile record counts, evidence and published report digests.
2. Select durable storage for the shared database and evidence. For a free-tier Workers design, prototype one authenticated reporting cycle, including session and second-factor checks, concurrent writes, document processing, reminder replay and a reproducible board report. Measure usage against the free limits.
3. Run the candidate beside Railway. Before switching the hostname, pause writes, reconcile the final changes and verify that only one scheduler can send reminders. Document how to transfer any new writes back before rolling back. Retire the old deployment only after acceptance.

[Pages limits](https://developers.cloudflare.com/pages/platform/limits/) · [Pages build configuration](https://developers.cloudflare.com/pages/configuration/build-configuration/) · [Container pricing](https://developers.cloudflare.com/containers/platform/pricing/) · [Container storage](https://developers.cloudflare.com/containers/guides/snapshots/)
