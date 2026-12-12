# Meridian

Monitoring and evaluation for a fictional public broadcaster. All records, people, figures and workbook fixtures are synthetic. This repository is for local demonstration only. Real data, official publication and outbound email are outside the demonstration.

The fictional demonstration covers workbook reconciliation through internal draft reporting. See [phase reviews](docs/GATES.md), [decisions](docs/DECISIONS.md) and [workbook comparisons](docs/PARITY_REPORT.md).

## Matters Arising rebuild

The first rebuild step strengthens the repository and database foundation. For the proposed interface, open [the interactive register study](design/register-review.html) as a downloaded HTML file. Search by reference, filter overdue resolutions, then open a row to inspect the accountable owner, Board expectation and outstanding evidence. All six records are fictional. The study operates locally and supports read-only interaction.

Follow the [step-by-step rebuild roadmap](docs/ROADMAP.md). The startup instructions below launch the existing demonstration.

## Local demonstration

Use Node 24 and pnpm 11.25.0. Install with `pnpm install --frozen-lockfile`. Run `pnpm run setup` once and enrol the printed key in a local authenticator. Keep the password and key private. Run `pnpm build` then `pnpm start` and open http://localhost:3000. Use the presenter menu to switch fictional roles.

For an isolated rehearsal run `pnpm portable` and open `dist/Meridian_Demo.html`. This edition has no access controls. Use only the included fictional data. Reset from the sidebar before repeating the script.

Run `pnpm typecheck` and `pnpm test`. Install Chromium with `pnpm exec playwright install chromium` or supply CHROMIUM_PATH. Run `PHASE4=1 REHEARSAL_PATH=dist/Meridian_Demo.html pnpm browser`. For service testing start the built service with a fresh DEMO_DB_DIR and run `PHASE4=1 pnpm browser`. The tests write synthetic data.

## Management walkthrough

Run `PHASE5=1 pnpm browser` with a fresh local demo service or add `REHEARSAL_PATH=dist/Meridian_Demo.html` for the offline exercise. See [the presenter guide](docs/WALKTHROUGH.md). Use a clean database for each service run. The fictional dates and the actual report generation timestamp are separate.
