import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {TOTP} from 'otpauth'
import {accountEmail} from '../packages/shared/work-email'
import {roster} from '../packages/shared/identity'
const accounts=JSON.parse(process.env.DEMO_ROSTER_ACCOUNTS!)
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH || undefined})
try {
  for(const [index,account] of accounts.entries()){
    const width=index%2 ? 390 : 1440
    const context=await browser.newContext({viewport:{width,height:900}})
    try {
      const page=await context.newPage()
      if(index === 0){
        const passwordOnly = process.env.DEMO_REQUIRE_ROSTER_TOTP === 'false'
        const invalid = await context.request.post('http://localhost:3000/api/login',{
          headers:{Origin:'http://localhost:3000'},
          data:{username:account.actor,password:passwordOnly ? 'incorrect-password' : account.password}
        })
        assert.equal(invalid.status(),401)
      }
      await page.goto('http://localhost:3000')
      const email = page.getByLabel('Work email',{exact:true})
      await page.getByText('@zbc.co.zw',{exact:true}).waitFor()
      const prefix = accountEmail(account.actor)!.split('@')[0]
      await email.fill(index % 2 ? prefix : prefix.toUpperCase()+'@ZBC.CO.ZW')
      assert.equal((await email.inputValue()).toLowerCase(),prefix)
      await page.getByLabel('Password',{exact:true}).fill(account.actor === 'manager' ? process.env.DEMO_MANAGER_PASSWORD ?? account.password : account.password)
      const code=page.getByLabel('One-time code',{exact:true})
      if(process.env.DEMO_REQUIRE_ROSTER_TOTP === 'false') assert.equal(await code.count(),0)
      else await code.fill(TOTP.generate({secret:account.secret}))
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
      await page.getByRole('button',{name:'Sign in',exact:true}).click()
      await page.locator('.mod-role').getByText(roster[account.actor].name,{exact:true}).waitFor({state:'attached'})
      const session=await context.request.get('http://localhost:3000/api/state')
      assert.equal((await session.json()).actor,account.actor)
      assert.equal(await page.getByLabel('View as',{exact:true}).count(),0)
      const switched=await context.request.post('http://localhost:3000/api/switch',{headers:{Origin:'http://localhost:3000'},data:{actor:'ceo'}})
      assert.equal(switched.status(),403)
    } finally { await context.close() }
  }
} finally { await browser.close() }
