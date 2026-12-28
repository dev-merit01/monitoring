import {build} from 'esbuild'
import fs from 'node:fs'
const out=await build({entryPoints:['apps/web/rehearsal.tsx'],bundle:true,format:'iife',minify:true,write:false,outdir:'dist',jsx:'automatic',target:'es2022',legalComments:'eof',define:{'process.env.NODE_ENV':'"production"'},loader:{'.woff2':'dataurl'}})
const css=out.outputFiles.find(f=>f.path.endsWith('.css')).text
const js=out.outputFiles.find(f=>f.path.endsWith('.js')).text.replace(/<\/script/gi,'<\\/script')
const logo='data:image/svg+xml;base64,'+fs.readFileSync('apps/web/public/zbc-login.svg').toString('base64')
const page=`<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; object-src 'none'; form-action 'none'; base-uri 'none'"><title>ZBC M&amp;E Hub — Offline rehearsal</title><style>${css}</style></head><body><div id="app"></div><noscript>Open this local rehearsal in a browser with JavaScript enabled.</noscript><script>${js.replaceAll("/zbc-login.svg",logo)}</script></body></html>`
fs.mkdirSync('dist',{recursive:true})
fs.writeFileSync('dist/Meridian_Demo.html',page)
