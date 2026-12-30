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
  async change(expected, actor, action, transform, presenter = 'presenter', file) {
    const prior = await this.read()
    if (expected !== null && expected !== prior.revision) throw Error('Workspace revision conflict.')
    const state = await transform(structuredClone(prior.state))
    const json = canonical(state)
    if (!file && action !== 'switch' && json === canonical(prior.state)) return prior
    const revision = prior.revision + 1
    const previous = prior.digest
    const event = { actor, action, presenter, at: new Date().toISOString(), request: crypto.randomUUID() }
    const digest = await sha256(encoder.encode(canonical([this.tenant, revision, previous, event, state])))
    // A competing writer inserts the same primary key. D1 rolls the whole batch back.
    const statements = [this.query('INSERT INTO workspace_version VALUES (?,?,?,?,?)',
      revision, previous, digest, JSON.stringify(event))]
    const addChunks = (sql, key, bytes) => {
      for (let i = 0; i < bytes.length; i += 32768) {
        statements.push(this.query(sql, key, i / 32768, bytes.slice(i, i + 32768)))
      }
    }
    addChunks('INSERT INTO state_chunk VALUES (?,?,?,?)', revision, encoder.encode(json))
    for (const document of (Array.isArray(file)?file:file?[file]:[])) {
      const bytes = new Uint8Array(document.bytes)
      if (await sha256(bytes) !== document.digest) throw Error('Upload checksum differs.')
      statements.push(this.query('INSERT INTO document VALUES (?,?,?) ON CONFLICT DO NOTHING', document.digest, bytes.length))
      addChunks('INSERT INTO document_chunk VALUES (?,?,?,?) ON CONFLICT DO NOTHING', document.digest, bytes)
    }
    if (action === 'portfolio') {
      const priorProjects = new Map((prior.state.portfolio?.projects ?? []).map(p => [p.id, p]))
      const priorIssues = new Map((prior.state.portfolio?.issues ?? []).map(i => [i.id, i]))
      for (const project of state.portfolio.projects) {
        if (canonical(project) !== canonical(priorProjects.get(project.id))) {
          statements.push(this.query('INSERT INTO project VALUES (?,?,?) ON CONFLICT(tenant,id) DO UPDATE SET record=excluded.record',
            project.id, JSON.stringify(project)))
        }
      }
      for (const issue of state.portfolio.issues) {
        if (canonical(issue) !== canonical(priorIssues.get(issue.id))) {
          statements.push(this.query('INSERT INTO operational_matter VALUES (?,?,?,?) ON CONFLICT(tenant,id) DO UPDATE SET project_id=excluded.project_id, record=excluded.record',
            issue.id, issue.projectId ?? null, JSON.stringify(issue)))
        }
      }
    }
    statements.push(this.db.prepare('UPDATE workspace_head SET revision=?,digest=? WHERE tenant=? AND revision=? AND digest=?').bind(
      revision, digest, this.tenant, prior.revision, previous))
    try {
      await this.db.batch(statements)
    } catch (error) {
      const head = await this.query('SELECT revision FROM workspace_head WHERE tenant=?').first()
      if (head && head.revision !== prior.revision) throw Error('Workspace revision conflict.')
      throw error
    }
    return { state, revision, digest }
  }
  async document(digest) {
    const meta = await this.query('SELECT size FROM document WHERE tenant=? AND digest=?', digest).first()
    if (!meta) return null
    // D1 serializes BLOBs as arrays. Limit each response while reading large originals.
    const bytes = new Uint8Array(meta.size)
    let offset = 0, part = 0
    while (offset < bytes.length) {
      const chunks = await this.query('SELECT part,bytes FROM document_chunk WHERE tenant=? AND digest=? AND part>=? ORDER BY part LIMIT 8', digest, part).all()
      if (!chunks.results.length) throw Error('Missing document chunk.')
      for (const chunk of chunks.results) {
        if (chunk.part !== part++ || !chunk.bytes.length) throw Error('Invalid document chunk.')
        bytes.set(chunk.bytes, offset)
        offset += chunk.bytes.length
      }
    }
    if (await sha256(bytes) !== digest) throw Error('Document checksum differs.')
    return bytes
  }
}
