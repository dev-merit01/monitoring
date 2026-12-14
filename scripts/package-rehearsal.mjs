import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { strToU8, zipSync } from 'fflate'

const destination = resolve(process.argv[2] || 'dist/Matters-Arising.zip')
const page = new Uint8Array(await readFile(new URL('../dist/Meridian_Demo.html', import.meta.url)))
const guide = [
  'ZBC management presentation | Fictional July 2026 board briefing',
  'Extract the ZIP and open index.html. A fresh rehearsal opens as the M&E Manager.',
  '1. Open the overdue Procurement request, record a follow-up for the department, then inspect the returned OB update.',
  '2. View as Engineering Overseer. Open the OB vehicle readiness request and read the manager findings.',
  '3. View as EBT OB Chief Engineer. Open Returns & Verification. Record both vehicles ready and cite signed inspections OB-01-0706 and OB-02-0708. Submit for manager review.',
  '4. View as EBT OB Manager. Open Returns & Verification, enter manager findings and forward to M&E.',
  '5. Return to the M&E Manager workspace. Open Returns & Verification, verify the evidence and generate the board report.',
  '6. View as COO. Compare BR-2 with BR-1. Procurement is still outstanding.',
  'Changes are stored in this browser. Use Codespaces or the authenticated service for their respective workflows.',
  'Use only the supplied fictional demonstration data on a trusted device.',
  '',
].join('\r\n')
const date = new Date(2020, 0, 1, 0, 0)
await mkdir(dirname(destination), { recursive: true })
await writeFile(destination, zipSync({ 'index.html': page, 'START-HERE.txt': strToU8(guide) }, { level: 9, mtime: date }))
console.log('Wrote ' + destination)
