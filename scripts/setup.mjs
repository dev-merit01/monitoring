import {randomBytes} from 'node:crypto'
import {existsSync,mkdirSync,writeFileSync,readFileSync} from 'node:fs'
import {Secret,TOTP} from 'otpauth'
if(!existsSync('.env')){
 mkdirSync('.demo',{recursive:true,mode:0o700})
 const secret=new Secret({size:20}).base32
 writeFileSync('.env',[
  'APP_ENV=demo','DEMO_MODE=1','DEMO_PASSWORD='+randomBytes(18).toString('base64url'),
  'DEMO_TOTP_SECRET='+secret,'API_ORIGIN=http://localhost:3000',
  'POSTGRES_PASSWORD='+randomBytes(18).toString('hex'),'NEXT_TELEMETRY_DISABLED=1','TURBO_TELEMETRY_DISABLED=1',''
 ].join('\n'),{mode:0o600,flag:'wx'})
 if(!process.argv.includes('--quiet')) {
  console.log('New local presenter account. Keep these credentials private. Add the following setup key to your authenticator app once.')
  console.log('Setup key',secret)
  console.log('Presenter password',readFileSync('.env','utf8').match(/^DEMO_PASSWORD=(.+)$/m)[1])
 }
} else if(!process.argv.includes('--quiet')) console.log('Local configuration already exists. The presenter setup key and password are in your private .env file.')
