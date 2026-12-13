# Meridian · Monitoring & Evaluation

Matters Arising tracks Board and committee resolutions from capture through independent verification and a Chair’s closing decision. The release includes a register, board, decision queue, action assignments, carry-forward view, versioned configuration and meeting packs. Demo Broadcasting Corporation and all supplied records are fictional.

**[Download the browser rehearsal](https://github.com/dev-merit01/monitoring/raw/refs/heads/main/downloads/Matters-Arising.zip)**. Extract the ZIP, open **index.html** and select a resolution or **Returns & Verification**. Use **View as** to try Secretariat capture, owner updates, M&E verification and Chair closure. Changes stay in your browser.

[Windows and Codespaces instructions](docs/OPEN_THE_APP.md) · [Module guide](modules/matters/MODULE.md) · [Architecture](docs/ARCHITECTURE.md) · [Roadmap](docs/ROADMAP.md)

## ZBC management presentation

Open **ZBC organisation** to find the fictional staff assigned to the EBT Radio, TV and Outside Broadcast teams, IT, ZBC Digital (social media), director portfolios and executive offices. **View as** groups the presenters by department. For a presentation, request an EBT OB vehicle-readiness update, submit the signed vehicle checklist as the EBT OB Chief Engineer, review it as the EBT OB Manager, verify it as M&E and open the generated board report as COO. Directors have read access to their own department’s returns. The Engineering Overseer can monitor all three EBT units. Procurement has a departmental head and data owner.

## Departmental reporting

Open **Returns & Verification** as the M&E Manager. Select a reporting month, request an update, choose the department and describe the results and evidence required. Switch to that department’s head to submit results with evidence details or a document reference. The M&E Manager or Officer can verify the submission or return it with findings for correction.

In **Manage templates**, the M&E Manager can save request titles, evidence instructions and response deadlines for recurring updates. Choose a template when issuing a request and adjust any prefilled value. Each user can select a status filter for their queue. The browser remembers this preference for that user.

Choose **Generate board report** to capture verified results for the selected month, then **Print / save PDF** to share the report. Each snapshot lists outstanding requests separately and retains the results available when it was generated.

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
