// The tenant comes from server configuration. The HTTP layer authorizes the actor.
const decoder = new TextDecoder('utf-8', { fatal: true })
const encoder = new TextEncoder()
const canonical = value => JSON.stringify(value, (_, item) => item && typeof item === 'object' && !Array.isArray(item)
  ? Object.fromEntries(Object.entries(item).sort(([a], [b]) => a < b ? -1 : a === b ? 0 : 1)) : item)
async function sha256(bytes) {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
  return Array.from(digest, n => n.toString(16).padStart(2, '0')).join('')
}
function combine(rows) {
  let size = 0
  const parts = rows.map(({ part, bytes }, index) => {
    if (index !== part) throw Error('Missing data chunk.')
    const chunk = new Uint8Array(bytes)
    size += chunk.byteLength
    return chunk
  })
  const result = new Uint8Array(size)
  let offset = 0
  for (const part of parts) {
    result.set(part, offset)
    offset += part.length
  }
  return result
}

export class WorkspaceStore {
  constructor(db, tenant) {
    this.db = db
    this.tenant = tenant
  }
  query(sql, ...args) {
    return this.db.prepare(sql).bind(this.tenant, ...args)
  }
  async read() {
    const row = await this.query(
      'SELECT v.* FROM workspace_version v JOIN workspace_head h USING(tenant,revision,digest) WHERE v.tenant=?'
    ).first()
    if (!row) throw Error('No imported workspace.')
    const chunks = await this.query('SELECT part,bytes FROM state_chunk WHERE tenant=? AND revision=? ORDER BY part', row.revision).all()
    const state = JSON.parse(decoder.decode(combine(chunks.results)))
    const actual = await sha256(encoder.encode(canonical([this.tenant, row.revision, row.previous, JSON.parse(row.event), state])))
    if (actual !== row.digest) throw Error('Workspace checksum differs.')
    return { state, revision: row.revision, digest: actual }
  }
  async document(digest) {
    const meta = await this.query('SELECT size FROM document WHERE tenant=? AND digest=?', digest).first()
    if (!meta) return null
    const chunks = await this.query('SELECT part,bytes FROM document_chunk WHERE tenant=? AND digest=? ORDER BY part', digest).all()
    const bytes = combine(chunks.results)
    if (bytes.length !== meta.size || await sha256(bytes) !== digest) throw Error('Document checksum differs.')
    return bytes
  }
}
