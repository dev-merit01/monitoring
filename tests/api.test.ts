import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { request } from 'node:http'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Secret, TOTP } from 'otpauth'
import { createService } from '../apps/api/service.ts'
import { openStore, tick } from '../apps/api/dispatch.ts'
import { Store, restrict, clearDemo, TENANT } from '../packages/db/index.ts'
import { apply, seed, type View, type State } from '../packages/shared/index.ts'

function actionUpdate(state: State) {
  return state.matters
    .find((m) => m.id === 'MA-003')
    ?.actions.find((a) => a.id === 'MA-003-1')
    ?.history.at(-1)?.note
}
function config() {
  return {
    NODE_ENV: 'test' as const,
    DEMO_MODE: '1',
    APP_ENV: 'test',
    DEMO_DB_DIR: 'memory://',
    DEMO_PASSWORD: randomBytes(24).toString('hex'),
    DEMO_TOTP_SECRET: new Secret({ size: 20 }).base32,
  }
}

test('Live mode, missing MFA and non-loopback plaintext origin refused', async () => {
  for (const override of [
    { APP_ENV: undefined },
    { APP_ENV: 'production' },
    { DEMO_MODE: '0' },
    { DEMO_TOTP_SECRET: '' },
    { DEMO_PASSWORD: 'short' },
    { API_ORIGIN: 'http://example.com' },
  ])
    await assert.rejects(() => createService({ ...config(), ...override }))
})
test('Presenter login, actor scoping, origin, revision, session expiry and MFA replay', async (t) => {
  const env = config()
  let clock = Date.now()
  const otp = new TOTP({ secret: env.DEMO_TOTP_SECRET })
  const service = await createService(env, () => clock)
  t.after(() => service.close())
  const server = await service.app.listen(0, '127.0.0.1')
  const port = server.address().port
  let cookie = ''
  const login = () => ({
    password: env.DEMO_PASSWORD,
    otp: otp.generate({ timestamp: clock }),
  })
  async function call(
    path: string,
    body?: unknown,
    headers: Record<string, string> = {},
  ) {
    const result = await new Promise<{
      status: number
      body: View & { error?: string }
      cookie?: string
      cache?: string
    }>((resolve, reject) => {
      const req = request(
        {
          host: '127.0.0.1',
          port,
          path: '/api/' + path,
          method: body === undefined ? 'GET' : 'POST',
          headers: {
            Host: '127.0.0.1:4100',
            Origin: 'http://localhost:3000',
            'Content-Type': 'application/json',
            Cookie: cookie,
            ...headers,
          },
        },
        (res) => {
          let raw = ''
          res.setEncoding('utf8')
          res.on('data', (chunk) => (raw += chunk))
          res.on('end', () =>
            resolve({
              status: res.statusCode!,
              body: raw ? JSON.parse(raw) : {},
              cookie: res.headers['set-cookie']?.[0],
              cache: res.headers['cache-control'],
            }),
          )
        },
      )
      req.on('error', reject)
      req.end(body === undefined ? undefined : JSON.stringify(body))
    })
    return result
  }
  assert.equal((await call('health')).status, 200)
  assert.equal((await call('state')).status, 401)
  assert.equal(
    (await call('state', undefined, { Host: 'example.com' })).status,
    403,
  )
  assert.equal(
    (await call('login', login(), { Origin: 'https://example.com' })).status,
    403,
  )
  assert.equal(
    (await call('login', login(), { 'Content-Type': 'text/plain' })).status,
    415,
  )
  assert.equal(
    (await call('login', { ...login(), password: 'incorrect' })).status,
    401,
  )
  assert.equal(
    (await call('login', { ...login(), password: 'x'.repeat(100000) })).status,
    413,
  )
  const session = await call('login', login())
  assert.equal(session.status, 200)
  assert.match(session.cookie!, /HttpOnly/)
  assert.match(session.cookie!, /SameSite=Strict/)
  assert.match(session.cache!, /no-store/)
  cookie = session.cookie!.split(';')[0]
  assert.equal((await call('login', login())).status, 401)
  assert.equal((await call('switch', { actor: 'worker' })).status, 403)
  assert.equal((await call('switch', { actor: '__proto__' })).status, 403)
  const actor = 'hr'
  const hr = await call('switch', { actor })
  assert.equal(hr.body.actor, actor)
  const { revision } = hr.body
  const command = {
    type: 'board',
    op: 'progress',
    id: 'MA-003',
    action: 'MA-003-1',
    version: 1,
    note: 'Reconciled the HR training schedule.',
  }
  const envelope = { actor, revision, command }
  assert.equal(
    (await call('command', { ...envelope, actor: 'manager' })).status,
    409,
  )
  assert.equal(
    (
      await call('command', {
        ...envelope,
        command: { ...command, action: 'MA-003-2' },
      })
    ).status,
    403,
  )
  assert.equal(
    (await call('command', { ...envelope, command: { ...command, note: ' ' } }))
      .status,
    422,
  )
  assert.equal(
    (await call('command', { ...envelope, tenant: 'other' })).status,
    400,
  )
  assert.equal(
    (await call('command', { ...envelope, command: { type: 'dispatch' } }))
      .status,
    403,
  )
  const write = await call('command', envelope)
  assert.equal(write.status, 200)
  assert.equal(actionUpdate(write.body.state), command.note)
  assert.equal((await call('command', envelope)).status, 409)
  assert.equal((await call('state')).body.revision, revision + 1)
  const finance = await call('switch', { actor: 'finance' })
  assert(!JSON.stringify(finance.body.state).includes(command.note))
  const manager = await call('switch', { actor: 'manager' })
  assert.equal(actionUpdate(manager.body.state), command.note)
  assert.equal(await service.store.verify(), true)
  assert.equal((await call('logout', {})).status, 204)
  assert.equal((await call('state')).status, 401)
  clock += 60000
  cookie = (await call('login', login())).cookie!.split(';')[0]
  clock += 3600001
  assert.equal((await call('state')).status, 401)
  for (let i = 0; i < 3; i++)
    assert.equal(
      (await call('login', { ...login(), password: 'incorrect' })).status,
      401,
    )
  assert.equal((await call('login', login())).status, 429)
})

test('Persistent restart, transaction-local role and tenant isolation, reset and altered event detection', async (t) => {
  const env = {
    ...config(),
    DEMO_DB_DIR: await mkdtemp(join(tmpdir(), 'demo-db-')),
  }
  let { store, db } = await openStore(env)
  t.after(async () => {
    await db.close()
    await rm(env.DEMO_DB_DIR, { recursive: true, force: true })
  })
  assert.equal(await store.seed(seed), false)
  const initial = await store.read()
  const note = 'Matched roster to the archived programme log.'
  const command = {
    type: 'board',
    op: 'progress',
    id: 'MA-003',
    action: 'MA-003-1',
    version: 1,
    note,
  }
  await store.change(initial.revision, 'hr', 'board', (s) =>
    apply(s, 'hr', command),
  )
  const other = new Store<State>(db, 'second-demo')
  await other.seed(seed)
  assert.notEqual(actionUpdate((await other.read()).state), note)
  await db.transaction(async (q) => {
    await restrict(q, TENANT)
    assert.equal(
      (await q("SELECT * FROM meridian.version WHERE tenant='second-demo'"))
        .length,
      0,
    )
    const [role] = await q<{ name: string; bypass: boolean }>(
      'SELECT current_user AS name, rolbypassrls AS bypass FROM pg_roles WHERE rolname=current_user',
    )
    assert.equal(role.name, 'meridian_demo_app')
    assert.equal(role.bypass, false)
  })
  await db.transaction(async (q) => {
    await restrict(q)
    assert.equal((await q('SELECT * FROM meridian.version')).length, 0)
  })
  await assert.rejects(
    () =>
      db.transaction(async (q) => {
        await restrict(q, TENANT)
        await q("UPDATE meridian.version SET digest='invalid'")
      }),
    /permission denied/,
  )
  await assert.rejects(
    () =>
      db.transaction(async (q) => {
        await restrict(q, TENANT)
        await q("INSERT INTO meridian.head VALUES ('foreign',0,'x')")
      }),
    /row-level security/,
  )
  await db.close()
  ;({ store, db } = await openStore(env))
  assert.equal(actionUpdate((await store.read()).state), note)
  assert.equal(await store.verify(), true)
  const after = await tick(store)
  assert.equal((await tick(store)).revision, after.revision)
  await db.transaction(async (q) => {
    await q(
      "UPDATE meridian.version SET digest='invalid' WHERE tenant=$1 AND revision=1",
      [TENANT],
    )
  })
  assert.equal(await store.verify(), false)
  await clearDemo(db)
  assert.equal(await store.seed(seed), true)
  assert.notEqual(actionUpdate((await store.read()).state), note)
  assert.equal((await new Store<State>(db, 'second-demo').read()).revision, 1)
})

test('Minutes originals are saved with the version and downloads respect the active role', async t=>{
  const env=config(), service=await createService(env)
  t.after(()=>service.close())
  const server=await service.app.listen(0,'127.0.0.1')
  const base='http://127.0.0.1:'+server.address().port+'/api/'
  const headers={'Host':'127.0.0.1:4100','Origin':'http://localhost:3000','Content-Type':'application/json','Cookie':''}
  // Use the gateway's configured Host while the test server listens on an ephemeral port.
  function fetch(url:string, options:{method?:string;headers:Record<string,string>;body?:string|Buffer}) {
    return new Promise<Response>((resolve,reject)=>{
      const req=request(url,options,res=>{
        const chunks:Buffer[]=[]
        res.on('data',chunk=>chunks.push(Buffer.from(chunk)))
        res.on('end',()=>resolve(new Response(Buffer.concat(chunks),{status:res.statusCode,headers:Object.fromEntries(Object.entries(res.headers).map(([key,value])=>[key,String(value)]))})))
      })
      req.on('error',reject)
      req.end(options.body)
    })
  }
  const post=(path:string,body:unknown)=>fetch(base+path,{method:'POST',headers,body:JSON.stringify(body)})
  const login=await post('login',{password:env.DEMO_PASSWORD,otp:TOTP.generate({secret:env.DEMO_TOTP_SECRET})})
  headers.Cookie=login.headers.get('set-cookie')!.split(';')[0]
  const view=await (await post('switch',{actor:'secretary'})).json() as View
  const {zipSync,strToU8}=await import('fflate')
  const bytes=Buffer.from(zipSync({'word/document.xml':strToU8('<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Resolution: Test standby equipment.</w:t></w:r></w:p></w:body></w:document>')}))
  const upload=()=>fetch(base+'minutes-file?'+new URLSearchParams({name:'test.docx',meeting:'Engineering',audience:'Board only',date:view.state.date,revision:String(view.revision)}),{method:'POST',headers:{...headers,'Content-Type':'application/octet-stream'},body:bytes})
  const response=await upload()
  assert.equal(response.status,200)
  const minutes=((await response.json()) as View).state.minutes!.at(-1)!
  assert.match(minutes.text,/Test standby/)
  const download=()=>fetch(base+'minutes-file/'+minutes.attachment!.digest,{headers})
  assert.deepEqual(Buffer.from(await (await download()).arrayBuffer()),bytes)
  assert.equal((await upload()).status,409)
  await post('switch',{actor:'it-owner'})
  assert.equal((await download()).status,403)
  assert.equal((await upload()).status,403)
})
