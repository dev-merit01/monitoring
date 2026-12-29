import {build} from 'esbuild'
import {cp,mkdir,rm,writeFile} from 'node:fs/promises'
import {createRequire} from 'node:module'
import {fileURLToPath} from 'node:url'
import path from 'node:path'
const dir=path.dirname(fileURLToPath(import.meta.url))
const req=createRequire(new URL('./client/package.json',import.meta.url))
const out=path.join(dir,'dist')
await rm(out,{recursive:true,force:true})
await mkdir(out,{recursive:true})
await cp(path.join(dir,'../apps/web/public'),out,{recursive:true})
await cp(req.resolve('pdfjs-dist/build/pdf.worker.min.mjs'),path.join(out,'pdf.worker.min.mjs'))
await build({entryPoints:{workspace:path.join(dir,'client-entry.tsx')},outdir:out,bundle:true,minify:true,
  format:'esm',splitting:true,jsx:'automatic',target:'es2022',nodePaths:[path.join(dir,'client/node_modules')],
  define:{'process.env.NODE_ENV':'"production"'},loader:{'.woff2':'file'}})
await writeFile(path.join(out,'index.html'),'<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>ZBC M&amp;E Hub</title><link rel="stylesheet" href="/workspace.css"></head><body><div id="app"></div><script type="module" src="/workspace.js"></script></body></html>')
await writeFile(path.join(out,'_headers'),"/*\n  X-Frame-Options: DENY\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: no-referrer\n  Content-Security-Policy: default-src 'self'; script-src 'self'; worker-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'\n")
