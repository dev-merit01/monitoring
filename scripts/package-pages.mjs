// Package only the fictional rehearsal. The server and its data have a separate deployment.
import { createHash } from 'node:crypto'
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises'

const source = new URL('../dist/Meridian_Demo.html', import.meta.url)
const output = new URL('../dist/cloudflare-pages/', import.meta.url)
const page = await readFile(source, 'utf8')
const scripts = [...page.matchAll(/<script>([\s\S]*?)<\/script>/gi)]
if (scripts.length !== 1) throw new Error('Expected one bundled rehearsal script.')
const hash = createHash('sha256').update(scripts[0][1]).digest('base64')
const files = new Map([
  ['index.html', page],
  ['404.html', '<!doctype html><html lang="en"><meta charset="utf-8"><title>Page unavailable</title><h1>Page unavailable</h1><p><a href="/">Open the fictional board rehearsal</a></p></html>'],
  ['_headers', [
    '/*',
    '  X-Content-Type-Options: nosniff',
    '  X-Robots-Tag: noindex, nofollow',
    '  Referrer-Policy: no-referrer',
    '  Cache-Control: no-cache',
    `  Content-Security-Policy: default-src 'none'; script-src 'sha256-${hash}'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; connect-src 'none'; frame-ancestors 'none'; form-action 'none'; base-uri 'none'`,
    '',
  ].join('\n')],
])
await mkdir(output, { recursive: true })
for (const name of await readdir(output)) {
  if (!files.has(name)) throw new Error('Unexpected file in Pages output. Build in a clean directory.')
}
for (const [name, content] of files) await writeFile(new URL(name, output), content)
console.log('Cloudflare Pages rehearsal is ready in dist/cloudflare-pages.')
