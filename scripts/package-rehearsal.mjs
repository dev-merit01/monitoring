import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { strToU8, zipSync } from 'fflate'

const destination = resolve(process.argv[2] || 'dist/Matters-Arising.zip')
const page = new Uint8Array(await readFile(new URL('../dist/Meridian_Demo.html', import.meta.url)))
const guide = [
  'Matters Arising | Fictional rehearsal',
  '',
  'Extract the ZIP, then open index.html in Microsoft Edge, Chrome or Firefox.',
  'Use the View as menu to rehearse the roles using the included fictional data.',
  'Changes are stored in this browser. Use Codespaces or the authenticated service for their respective workflows.',
  'Use only the supplied fictional demonstration data on a trusted device.',
  '',
].join('\r\n')
const date = new Date(2020, 0, 1, 0, 0)
await mkdir(dirname(destination), { recursive: true })
await writeFile(destination, zipSync({ 'index.html': page, 'START-HERE.txt': strToU8(guide) }, { level: 9, mtime: date }))
console.log('Wrote ' + destination)
