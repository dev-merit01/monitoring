// Run against a private, consistent PGlite dumpDataDir archive, on a trusted host.
// node scripts/export-cloudflare.mjs source.tar.gz new-private-directory
import { PGlite } from '@electric-sql/pglite'
import { createHash } from 'node:crypto'
import { mkdir, open, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const [source, destination] = process.argv.slice(2)
if (!source || !destination) throw new Error('Expected a PGlite archive and a new output directory.')
const db = await PGlite.create({ loadDataDir: new Blob([await readFile(source)]) })
const tables = {
  head: ['tenant'],
  version: ['tenant', 'revision'],
  project: ['tenant', 'id'],
  operational_matter: ['tenant', 'id'],
  minutes_file: ['tenant', 'digest'],
}
try {
  await mkdir(destination, { mode: 0o700 })
  const manifest = {}
  await db.transaction(async tx => {
    await tx.exec("SET TRANSACTION READ ONLY; SET LOCAL bytea_output = 'hex'; SET LOCAL row_security = off")
    const inventory = await tx.query("SELECT tablename FROM pg_tables WHERE schemaname = 'meridian'")
    const names = inventory.rows.map(row => row.tablename).sort()
    if (JSON.stringify(names) !== JSON.stringify(Object.keys(tables).sort())) {
      throw new Error('Source schema differs from the expected table inventory.')
    }
    for (const [table, keys] of Object.entries(tables)) {
      const file = await open(join(destination, table + '.ndjson'), 'wx', 0o600)
      const hash = createHash('sha256')
      let count = 0
      try {
        // Stream one row per fetch because an audit snapshot or document can be large.
        await tx.exec('DECLARE export_rows CURSOR FOR SELECT row_to_json(t)::text AS body FROM meridian.' +
          table + ' AS t ORDER BY ' + keys.join(','))
        for (;;) {
          const { rows } = await tx.query('FETCH NEXT FROM export_rows')
          if (!rows.length) break
          const line = rows[0].body + '\n'
          await file.writeFile(line)
          hash.update(line)
          count++
        }
        await tx.exec('CLOSE export_rows')
        await file.sync()
      } finally {
        await file.close()
      }
      manifest[table] = { rows: count, sha256: hash.digest('hex') }
    }
  })
  // This completion marker is written only after every table has been exported.
  await writeFile(join(destination, 'manifest.json'), JSON.stringify(manifest, null, 2), { flag: 'wx', mode: 0o600 })
} finally {
  await db.close()
}
