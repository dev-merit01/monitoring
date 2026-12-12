# Meridian · Matters Arising

Matters Arising tracks Board and committee resolutions from capture through independent verification and a Chair’s closing decision. The release includes a register, board, decision queue, action assignments, carry-forward view, versioned configuration and meeting packs. Demo Broadcasting Corporation and all supplied records are fictional.

**[Download the browser rehearsal](https://github.com/dev-merit01/monitoring/raw/refs/heads/main/downloads/Matters-Arising.zip)**. Extract the ZIP, open **index.html** and select a resolution. Use **View as** to try Secretariat capture, owner updates, M&E verification and Chair closure. Changes stay in your browser.

[Windows and Codespaces instructions](docs/OPEN_THE_APP.md) · [Module guide](modules/matters/MODULE.md) · [Architecture](docs/ARCHITECTURE.md) · [Roadmap](docs/ROADMAP.md)

## Local demonstration

Install Node 24.24.0 and pnpm 11.25.0. From the repository root run the following commands. The setup command prints a local presenter password and a key to enrol in your authenticator.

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
