import {roster} from '../packages/shared/identity'
import {randomBytes} from 'node:crypto'
import {Secret} from 'otpauth'
import {spawnSync} from 'node:child_process'
const accounts=Object.keys(roster).map(actor=>({actor,password:randomBytes(24).toString('hex'),secret:new Secret({size:20}).base32}))
const result=spawnSync(process.execPath,['scripts/check-service.mjs','tests/roster-browser.ts'],{stdio:'inherit',env:{...process.env,DEMO_MANAGER_PASSWORD:randomBytes(4).toString('hex'),DEMO_ROSTER_ACCOUNTS:JSON.stringify(accounts)}})
process.exit(result.status??1)
