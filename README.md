# ZBC M&E Hub · Monitoring & Evaluation

Matters Arising tracks Board and committee resolutions from capture through independent verification and a Chair’s closing decision. The release includes a register, board, decision queue, action assignments, carry-forward view, versioned configuration and meeting packs. Demo Broadcasting Corporation and all supplied records are fictional.

**[Download the browser rehearsal](https://github.com/dev-merit01/monitoring/raw/refs/heads/main/downloads/Matters-Arising.zip)**. Extract the ZIP and open **index.html** to open the M&E Manager workspace. Follow **START-HERE.txt** to rehearse the departmental reporting workflow. Use **View as** to explore the Board resolution workflow afterwards. Changes stay in your browser.

[Windows and Codespaces instructions](docs/OPEN_THE_APP.md) · [Module guide](modules/matters/MODULE.md) · [Architecture](docs/ARCHITECTURE.md) · [Roadmap](docs/ROADMAP.md)

## ZBC management presentation

A fresh workspace opens with the M&E Manager’s July 2026 work queue. Open overdue Procurement to record a follow-up, then review the outstanding OB evidence. BR-1 contains three fictional updates: verified ZBC Digital campaign reach, OB vehicle readiness returned for a missing signed inspection, and an outstanding Procurement delivery update. Follow START-HERE.txt in the rehearsal ZIP to move the OB correction through the Chief Engineer, OB Manager and M&E Officer. Compare the next board report with BR-1. Existing workspaces retain their records; extract the demo into a new folder and use a fresh browser profile for a clean presentation.

Open **ZBC organisation** to find the fictional staff assigned to the EBT Radio, TV and Outside Broadcast teams, IT, ZBC Digital (social media), director portfolios and executive offices. **View as** groups the presenters by department. Directors have read access to their own department’s returns. The Engineering Overseer can monitor all three EBT units. Procurement has a departmental head and data owner.

## Departmental reporting

Open **Returns & Verification** as the M&E Manager. Select a reporting month, request an update, choose the department and describe the results and evidence required. Switch to that department’s head to submit results with evidence details or a document reference. The M&E Manager or Officer can verify the submission or return it with findings for correction.

In **Manage templates**, the M&E Manager can save request titles, evidence instructions and response deadlines for recurring updates. Choose a template when issuing a request and adjust any prefilled value. Each user can select a status filter for their queue. The browser remembers this preference for that user.

Choose **Generate board report** to capture verified results for the selected month, then **Print / save PDF** to share the report. Each snapshot lists outstanding requests separately and retains the results available when it was generated.

## Cloudflare Pages rehearsal

Use `pnpm build:pages` to build a browser-only demonstration from the current source. The Pages output directory is `dist/cloudflare-pages`. Use fictional records on a trusted device. Each browser keeps its own changes. [Hosting settings and migration notes](docs/CLOUDFLARE.md)

## Local demonstration

Install Python 3.9 or later (available as `python3`), Node 24.24.0 and pnpm 11.25.0. From the repository root run the following commands. The setup command prints a local presenter password and a key to enrol in your authenticator.

```sh
pnpm install --frozen-lockfile
pnpm run setup
pnpm build
pnpm start
```

Open [localhost:3000](http://localhost:3000) and sign in with the presenter password and a current authenticator code. The local service uses PGlite by default. To use the PostgreSQL 16 Compose stack instead, run `docker compose up --build --wait` after setup. Both options use port 3000.

## Verification

```sh
pnpm typecheck
pnpm test
pnpm build
pnpm portable
pnpm exec playwright install chromium
node scripts/check-service.mjs tests/matters-browser.ts
REHEARSAL_PATH=dist/Meridian_Demo.html node --import tsx tests/matters-browser.ts
```

The service test starts a disposable database and exercises the authenticated application. The rehearsal test exercises the downloaded edition’s entry point. The last command uses POSIX shell environment syntax. On PowerShell, run `$env:REHEARSAL_PATH='dist/Meridian_Demo.html'` before `node --import tsx tests/matters-browser.ts`.

## Development

Use `main` as the base for new changes. Add future modules through the [catalogue](modules/catalog/index.json), with their own command and access tests. To scaffold a planned entry, run `pnpm gen:module "Module name"`. Keep local enrolment credentials, database directories and real evidence outside Git.

For username-and-password sign-in during roster development, set `DEMO_REQUIRE_ROSTER_TOTP=false` on the demo service and redeploy. Set it to `true` (or remove it) and redeploy to require each account’s existing authenticator again.
