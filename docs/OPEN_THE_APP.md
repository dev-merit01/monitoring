# Open Matters Arising

## On Windows

[Download the Matters Arising ZIP](https://github.com/dev-merit01/monitoring/raw/refs/heads/rebuild/foundation/downloads/Matters-Arising.zip). In Downloads, right-click **Matters-Arising.zip**, choose **Extract All**, open the extracted folder and double-click **index.html**. The first screen is the resolution register. This edition runs locally in your browser.

If your browser or organisation blocks ZIP downloads, open the [rebuild branch on GitHub](https://github.com/dev-merit01/monitoring/tree/rebuild/foundation) and follow the Codespaces option below.

## In GitHub Codespaces

1. Sign in to GitHub, open the rebuild branch, then choose **Code → Codespaces → Create codespace** for that branch.
2. Wait for dependency installation and the rehearsal build. The workspace forwards port **4173**, labelled **Open Matters Arising**. If a browser tab does not open automatically, open **Ports** in the editor and click the globe beside **4173**. Keep port visibility **Private**.
3. In the register, search for a resolution by name or reference and select its title. Choose **View as** to rehearse a different role. The data and role changes belong to your browser rehearsal.
4. When you finish, stop the codespace from your [Codespaces list](https://github.com/codespaces).

This route uses your GitHub account's Codespaces access and quota. The fictional rehearsal starts automatically when the codespace starts. To rebuild after a code change or restart the rehearsal, run `bash .devcontainer/start.sh` from the repository terminal.

## Authenticated service

The ZIP and Codespaces rehearsal use the same application screens with browser storage and fictional role switching. For durable database records and real session checks, run the [local service instructions](../README.md#local-demonstration). The full service uses its own presenter password and authenticator setup.

## Rebuild the download

With the project's pinned Node and pnpm versions installed, run the following from the repository directory.

```sh
pnpm install --frozen-lockfile
pnpm run portable
node scripts/package-rehearsal.mjs downloads/Matters-Arising.zip
```
