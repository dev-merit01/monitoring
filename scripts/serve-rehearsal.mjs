import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'

const bundle = new URL('../dist/Meridian_Demo.html', import.meta.url)
const port = Number(process.env.REHEARSAL_PORT || 4173)
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('Set REHEARSAL_PORT to a valid TCP port.')
}

// Serve exactly one fictional application. The repository, credentials, API and
// workspace files are outside the rehearsal's HTTP surface.
await readFile(bundle)
const server = createServer(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Referrer-Policy', 'no-referrer')
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { Allow: 'GET, HEAD' }).end()
    return
  }
  const path = req.url?.split('?')[0]
  if (path === '/healthz') {
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' })
    res.end(req.method === 'HEAD' ? undefined : 'meridian-rehearsal-ready')
    return
  }
  if (path !== '/' && path !== '/index.html') {
    res.writeHead(404).end()
    return
  }
  try {
    const page = await readFile(bundle)
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Length': page.length })
    res.end(req.method === 'HEAD' ? undefined : page)
  } catch {
    res.writeHead(503, { 'Content-Type': 'text/plain; charset=utf-8' })
    res.end('The rehearsal is building. Refresh when the build finishes.')
  }
})

server.on('error', (error) => {
  console.error('Could not start the rehearsal.', error.message)
  process.exitCode = 1
})
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => server.close())
server.listen(port, '127.0.0.1', () => console.log('Matters Arising is ready at http://127.0.0.1:' + port))
