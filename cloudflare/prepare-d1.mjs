// node cloudflare/prepare-d1.mjs PRIVATE_EXPORT_DIRECTORY NEW_PRIVATE_SQL_FILE
// Apply only to a new empty D1 database. The SQL contains confidential data.
import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { link, open, readFile, unlink } from 'node:fs/promises'
import { join } from 'node:path'
import { createInterface } from 'node:readline'

const [source, destination] = process.argv.slice(2)
if (!source || !destination) throw Error('Expected export directory and new SQL filename.')
const manifest = JSON.parse(await readFile(join(source, 'manifest.json'), 'utf8'))
const tables = ['head', 'version', 'project', 'operational_matter', 'minutes_file']
if (Object.keys(manifest).sort().join() !== [...tables].sort().join()) throw Error('Unexpected manifest tables.')
const heads = new Map()
const zero = '0'.repeat(64)
const digest = bytes => createHash('sha256').update(bytes).digest('hex')
const canonical = value => JSON.stringify(value, (_, x) => x && typeof x === 'object' && !Array.isArray(x)
  ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => a < b ? -1 : a === b ? 0 : 1)) : x)
const sqlValue = value => {
  if (value === null) return 'NULL'
  if (Number.isSafeInteger(value)) return String(value)
  if (Buffer.isBuffer(value)) return "X'" + value.toString('hex') + "'"
  if (typeof value !== 'string' || value.includes('\0')) throw Error('Unsupported SQL value.')
  return "'" + value.replaceAll("'", "''") + "'"
}
const partial = destination + '.' + crypto.randomUUID()
const file = await open(partial, 'wx', 0o600)
async function insert(table, values) {
  const sql = 'INSERT INTO ' + table + ' VALUES (' + values.map(sqlValue).join(',') + ');\n'
  if (Buffer.byteLength(sql) > 99000) throw Error('Record exceeds D1 statement limit: ' + table)
  await file.writeFile(sql)
}
async function chunks(table, keys, bytes) {
  for (let offset = 0, part = 0; offset < bytes.length; offset += 32768, part++) {
    await insert(table, [...keys, part, bytes.subarray(offset, offset + 32768)])
  }
}
try {
  await file.writeFile(await readFile(new URL('./schema.sql', import.meta.url)))
  for (const table of tables) {
    const hash = createHash('sha256')
    let count = 0
    const stream = createReadStream(join(source, table + '.ndjson'))
    stream.on('data', bytes => hash.update(bytes))
    const lines = createInterface({ input: stream, crlfDelay: Infinity })
    for await (const line of lines) {
      const row = JSON.parse(line)
      const { tenant, revision } = row
      if (table === 'head') {
        if (heads.has(tenant) || !Number.isSafeInteger(revision) || revision < 1) throw Error('Invalid tenant head.')
        heads.set(tenant, { revision, digest: row.digest, seen: 0, last: zero })
        await insert('workspace_head', [tenant, revision, row.digest])
      } else {
        const head = heads.get(tenant)
        if (!head) throw Error('Missing tenant head.')
        if (table === 'version') {
          const actual = digest(canonical([tenant, revision, row.previous, row.event, row.data]))
          if (revision !== head.seen + 1 || head.last !== row.previous || actual !== row.digest) throw Error('Audit history differs.')
          head.seen = revision
          head.last = actual
          await insert('workspace_version', [tenant, revision, row.previous, actual, JSON.stringify(row.event)])
          await chunks('state_chunk', [tenant, revision], Buffer.from(JSON.stringify(row.data)))
        } else if (table === 'minutes_file') {
          if (!/^\\x(?:[0-9a-f]{2})*$/.test(row.contents)) throw Error('Invalid document encoding.')
          const bytes = Buffer.from(row.contents.slice(2), 'hex')
          if (digest(bytes) !== row.digest) throw Error('Document checksum differs.')
          await insert('document', [tenant, row.digest, bytes.length])
          await chunks('document_chunk', [tenant, row.digest], bytes)
        } else {
          const keys = table === 'project' ? [tenant, row.id] : [tenant, row.id, row.project_id]
          await insert(table, [...keys, JSON.stringify(row.record)])
        }
      }
      count++
    }
    if (count !== manifest[table].rows || hash.digest('hex') !== manifest[table].sha256) throw Error('Export mismatch: ' + table)
  }
  if (!heads.size || [...heads.values()].some(h => h.seen !== h.revision || h.last !== h.digest)) throw Error('Incomplete history.')
  await file.sync()
  await file.close()
  await link(partial, destination)
} finally {
  await file.close()
  await unlink(partial)
}
