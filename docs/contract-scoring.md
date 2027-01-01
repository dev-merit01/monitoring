# ZBC contract scoring

The Cloudflare Worker serves the contract API from D1. Apply the additive migration in `cloudflare/migrations` to the intended D1 database using Wrangler's D1 migration command and the project's existing configuration. The local demonstration API uses the same SQL and engine via Node SQLite. Set `ZBC_CONTRACT_DB` to the intended private database path when running the local API. Existing workspace records retain their IDs. Apply the migration before enabling the updated Worker.

## Private UAT import

With Python and openpyxl available, run from the repository root:

```sh
ALLOW_UAT_SEED=true python scripts/seed_zbc_data.py "$integrated_workbook" "$standalone_workbook" "$private_database"
node scripts/check-contract-workbooks.mjs "$private_database"
```

For D1 UAT, add `--emit-sql "$private_import"` to produce a new private import file. Apply it to the selected UAT database after its schema migration. The importer only inserts missing stable keys. It reports conflicting existing values without overwriting stakeholder edits. Keep the workbooks, resulting SQL, attachments and UAT database outside the repository. Production schema migration is independent of UAT data import.

## Assessment history

Executive Scorecards exposes Integrated, Standalone (CEO) and Reconciled histories. Standalone scores use the source agreed column. The Integrated score selects Agreed, Consultant, Self or System in descending precedence. The 2026 Q3 update has a reporting cutoff of Q3. Future period proposals become eligible when M&E advances the reporting quarter in System Configuration. The quarterly return stores a single numeric value for each indicator, year and quarter. The import preserves workbook references and comments; original departmental evidence files can be attached separately.

Half-year and full-year flows require all targeted quarters. Latest observations require the closing quarter. A partially observed period may have a displayed numeric result and a human rating even when its system proposal is withheld. Review the score, rated weight, ratio of rated contract rows and basis distribution together. A measured-only score counts numeric actuals and is independent of verification. Contract weight discrepancies and source conflicts remain visible pending recorded decisions.

## Verification

`npm test` runs the existing application suite and contract rules/command tests. The workbook reconciliation command above checks eight contract/period/history combinations, including unrated future periods. Compare PDF and Excel exports from the same saved snapshot. Each snapshot pins its data and scoring rules and has a separate approval record.

For the authenticated desktop and mobile acceptance check, build the Cloudflare client, then run `node --import tsx scripts/check-contract-browser.mts "$private_database"`. The check copies the UAT data to a disposable database, uses a local API and verifies scorecard headers, the eight-link navigation, the KPI drawer and the figures in both export formats. It requires Chromium (optionally set `CHROMIUM_PATH`), Playwright and `pdftotext`.
