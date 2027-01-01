/** Runs the current module from the same entry point that staff open. */
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdir, readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright'
import AxeBuilder from '@axe-core/playwright'
import { PDFDocument } from 'pdf-lib'
import { unzipSync,strFromU8,zipSync,strToU8 } from 'fflate'
import { TOTP } from 'otpauth'

const portable = process.env.REHEARSAL_PATH
const target = portable
  ? pathToFileURL(resolve(portable))
  : new URL(process.env.BASE_URL || 'http://localhost:3000')
if (!portable) {
  assert(['localhost', '127.0.0.1', '[::1]'].includes(target.hostname))
  assert(
    process.env.DEMO_PASSWORD && process.env.DEMO_TOTP_SECRET,
    'Run the disposable service test wrapper.',
  )
}
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
})
try {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 960 },
    timezoneId: 'Africa/Harare',
  })
  const page = await context.newPage()
  page.setDefaultTimeout(12_000)
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  const dialog = page.getByRole('dialog')
  const btn = (title: string) =>
    page.getByRole('button', { name: title, exact: true })
  const actor = page.getByRole('combobox', { name: 'View as', exact: true })
  async function openSection(label: string) {
    const field=page.getByLabel('Search workspace',{exact:true})
    await field.fill(label)
    await page.locator('.shell-results').getByRole('button',{name:label,exact:true}).click()
  }
  async function openReturns(){
    await page.getByRole('button',{name:/^My Action Queue/}).click()
    await page.getByRole('button',{name:/^Requests & Reminders/}).click()
    await btn('Open returns & verification').click()
  }
  async function openAssigned(){
    await page.getByRole('button',{name:/^My Action Queue/}).click()
    await page.getByLabel('Queue options').click()
    await btn('All assigned work').click()
  }
  async function switchTo(id: string) {
    if(await dialog.isVisible()) await page.keyboard.press('Escape')
    if ((await actor.inputValue()) === id) return
    await actor.selectOption(id)
    await page.waitForFunction(
      (value) =>
        document.querySelector<HTMLSelectElement>('[aria-label="View as"]')
          ?.value === value &&
        !document.querySelector<HTMLSelectElement>('[aria-label="View as"]')
          ?.disabled,
      id,
    )
  }
  async function checkLayout(label: string) {
    for (const [width, height] of [
      [320, 568],
      [390, 844],
      [600, 960],
      [768, 1024],
      [844, 390],
      [960, 640],
      [1024, 768],
      [1440, 900],
      [1920, 1080],
    ]) {
      await page.setViewportSize({ width, height })
      const problems = await page.evaluate(async () => {
        await document.fonts.ready
        await new Promise(requestAnimationFrame)
        const issues: string[] = []
        if (document.documentElement.scrollWidth > innerWidth + 1)
          issues.push('page overflow')
        const header = document
          .querySelector('.mod-header')
          ?.getBoundingClientRect()
        const brand = document
          .querySelector('.mod-brand')
          ?.getBoundingClientRect()
        if (
          header &&
          brand &&
          (brand.top < header.top || brand.bottom > header.bottom)
        )
          issues.push('brand clipped')
        for (const title of document.querySelectorAll('.return-item strong')) {
          if (title.getBoundingClientRect().width < 96)
            issues.push('request title squeezed')
        }
        for (const control of document.querySelectorAll(
          'form input,form textarea,form select',
        )) {
          const bounds = control.getBoundingClientRect()
          if (
            bounds.width &&
            (bounds.left < -1 || bounds.right > innerWidth + 1)
          )
            issues.push('form control off screen')
        }
        return issues
      })
      assert.deepEqual(problems, [], label + ' at ' + width + ' × ' + height)
    }
    await page.setViewportSize({ width: 1440, height: 960 })
  }
  async function checkView(label: string) {
    await checkLayout(label)
    for (const width of [1440, 1024, 390]) {
      await page.setViewportSize({ width, height: 900 })
      await page.evaluate(async () => {
        await document.fonts.ready
        await new Promise((r) => requestAnimationFrame(r))
      })
      assert(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
        'Overflow on ' + label + ' at ' + width,
      )
      const { violations } = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze()
      assert.deepEqual(
        violations.map((v) => ({
          rule: v.id,
          nodes: v.nodes.map((n) => n.target),
        })),
        [],
        label + ' at ' + width,
      )
      if (process.env.SHOTS) {
        await mkdir(process.env.SHOTS, { recursive: true })
        await page.screenshot({
          path: resolve(
            process.env.SHOTS,
            (portable ? 'portable' : 'service') +
              '-' +
              label +
              '-' +
              width +
              '.png',
          ),
        })
      }
    }
    await page.setViewportSize({ width: 1440, height: 960 })
  }
  await page.goto(target.href)
  if (!portable) {
    await btn('Sign in').waitFor()
    await checkLayout('sign in')
    await page
      .getByLabel('Password', { exact: true })
      .fill(process.env.DEMO_PASSWORD!)
    await page
      .getByLabel('One-time code', { exact: true })
      .fill(TOTP.generate({ secret: process.env.DEMO_TOTP_SECRET! }))
    await btn('Sign in').click()
  }
  await page.getByRole('heading', { name:'Welcome back, Blessing' }).waitFor()
  assert.equal(await page.getByRole('heading', { name:'M&E Manager workspace' }).count(), 0)
  await page.getByRole('button',{name:/^My Action Queue/}).click()
  await page.getByRole('heading',{name:'My Action Queue'}).waitFor()
  assert.equal(await page.locator('.aq-list article').count(),4)
  assert.deepEqual(await page.locator('.aq-kpis strong').allTextContents(),['1','2','1'])
  await page.locator('.aq-list article').first().getByRole('button',{name:'View',exact:true}).click()
  await dialog.getByRole('heading',{name:'Audit trail'}).waitFor()
  await page.keyboard.press('Escape')
  await checkLayout('personal action queue')
  assert.equal(await page.getByRole('navigation',{name:'Primary'}).locator('a,button').count(),8)
  await btn('Strategic Pillars & KPIs').click()
  const performance = page.locator('section.rb').first()
  assert.equal(await performance.locator('.rb-stats strong').count(),4)
  const register=performance.locator('summary').filter({hasText:'Shared indicator register'})
  await register.click()
  await checkLayout('shared indicator register')
  await register.click()
  await performance.locator('details.rb-card > summary').first().click()
  await checkLayout('expanded strategic indicators')
  await choose('Reporting period', 'Q1 2027')
  await performance.getByRole('button',{name:/Add KPI/}).click()
  await dialog.getByLabel('Indicator name').fill('Verified broadcast coverage')
  await dialog.getByLabel('Target',{exact:true}).fill('80')
  await dialog.getByRole('button',{name:'Save Changes'}).click()
  await dialog.waitFor({state:'hidden'})
  await performance.getByText('Verified broadcast coverage',{exact:true}).waitFor()
  await btn('Executive Scorecards').click()
  await btn('Board Chair Scorecard').click()
  await performance.getByRole('heading',{name:'Contract assessment'}).waitFor()
  await btn('Employee Performance').click()
  await checkLayout('employee performance table')
  await performance.getByRole('button',{name:'View Scorecard'}).first().click()
  await dialog.getByText(/Delivery score/).waitFor()
  await page.keyboard.press('Escape')
  const exported=page.waitForEvent('download')
  await btn('Export Pack').click()
  assert.match((await exported).suggestedFilename(),/Employee performance.*csv$/)

  await btn('Checkpoint Calendar').click()
  const grid=page.getByRole('region',{name:'Monthly checkpoints'})
  const busyDay=grid.locator('.zc-day').filter({has:page.locator('.zc-more')}).first()
  assert.equal(await busyDay.locator('.zc-item').count(),2)
  await busyDay.getByRole('button',{name:/more$/}).click()
  const overflow=page.getByRole('dialog',{name:/Checkpoints for/})
  assert(await overflow.locator('.zc-item').count()>2)
  await overflow.locator('.zc-item').last().click()
  await dialog.getByText('Assigned officer',{exact:true}).waitFor()
  await page.keyboard.press('Escape')
  await btn('Schedule List').click()
  await page.getByLabel('Search checkpoints or project codes').fill('RBM-1')
  assert.equal(await page.locator('.zc-list button').count(),4)
  await checkLayout('checkpoint schedule list')
  await btn('Month Grid').click()
  await checkLayout('checkpoint month grid')
  for (const width of [1440, 390]) {
    await page.setViewportSize({width, height:900})
    for (const [date, weekday] of [['2027-01-01', 'Fri'], ['2027-02-01', 'Mon']]) {
      let displayed = await grid.locator('time').first().getAttribute('datetime')
      while (displayed && displayed !== date) {
        await btn(displayed < date ? 'Next month' : 'Previous month').click()
        displayed = await grid.locator('time').first().getAttribute('datetime')
      }
      const headers = grid.locator('.zc-weekday')
      assert.deepEqual(await headers.allTextContents(), ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'])
      const heading = await headers.filter({hasText: weekday}).boundingBox()
      const firstDay = await grid.locator('.zc-day').filter({has:page.locator('time[datetime="'+date+'"]')}).boundingBox()
      assert(heading && firstDay && Math.abs(heading.x-firstDay.x)<1)
      const reach = await grid.evaluate(el => {
        const monday = el.querySelector('.zc-weekday')!
        const sunday = el.querySelectorAll('.zc-weekday')[6]
        const left = monday.getBoundingClientRect().left
        const frame = el.getBoundingClientRect()
        el.scrollLeft = el.scrollWidth
        const right = sunday.getBoundingClientRect().right
        return {leftVisible:left >= frame.left && left < frame.left+2, rightVisible:right <= frame.right+1, scroll:el.scrollLeft}
      })
      assert(reach.leftVisible && reach.rightVisible)
      if (width === 390) assert(reach.scroll>0)
    }
  }
  await page.setViewportSize({width:1440,height:960})
  await btn('Today').click()
  await grid.locator('[aria-current=date]').waitFor()
  await page.setViewportSize({width:320,height:568})
  await btn('Open navigation').click()
  await dialog.getByRole('button',{name:'Settings',exact:true}).click()
  await page.getByPlaceholder('Search name, email, or title...').fill('Engineer')
  await checkLayout('staff directory')
  await page.getByPlaceholder('Search name, email, or title...').fill('Helliate Rushwaya')
  const chairRow = page.getByRole('row').filter({hasText:'Helliate Rushwaya'})
  await chairRow.getByText('Executive Viewer').waitFor()
  // The legacy closure scenario below needs a designated signatory in this disposable dataset.
  await chairRow.getByRole('button', {name:'Edit'}).click()
  await dialog.getByLabel('Email', {exact:true}).fill('chair@example.test')
  await dialog.getByLabel('System role').selectOption('Project Owner')
  await dialog.getByRole('button', {name:'Save Staff Member'}).click()
  await chairRow.getByText('Project Owner').waitFor()
  await page.setViewportSize({width:700,height:390})
  await btn('Open navigation').click()
  await page.setViewportSize({width:1440,height:960})
  await dialog.waitFor({state:'hidden'})
  await openReturns()
  await checkLayout('manager dashboard')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.getByRole('button', { name: 'Studio spares delivery', exact: true }).first().click()
  await dialog.waitFor()
  await page.keyboard.press('Escape')
  await page.setViewportSize({ width: 1440, height: 960 })

  await page.getByRole('heading', { name:'Overdue departmental responses (1)' }).waitFor()
  await page.getByRole('button', {name:'Procurement · Studio spares delivery',exact:true}).click()
  await page.getByText('Follow up with department', {exact:true}).click()
  await page.getByLabel('Follow-up message').fill('Please confirm the supplier delivery date.')
  await btn('Save follow-up').click()
  await page.getByText('Please confirm the supplier delivery date.', {exact:false}).first().waitFor()
  await switchTo('procurement-head')
  await openReturns()
  await page.locator('.rv-table tr').filter({hasText:'Studio spares delivery'}).click()
  await page.getByText('Please confirm the supplier delivery date.', {exact:false}).first().waitFor()
  await switchTo('coo')
  await openReturns()
  await page.getByRole('heading', { name:'Returns & Verification' }).waitFor()
  assert.equal(await actor.inputValue(), 'coo')
  const report = page.locator('.return-report')
  const counts = () => report.locator('dd').allTextContents()
  assert.deepEqual(await counts(), ['3','1','2'])
  assert.match(await report.innerText(), /48,200/)
  await switchTo('oversea')
  await openReturns()
  await page.locator('.rv-table tr').filter({hasText:'OB vehicle readiness'}).click()
  await page.getByText(/Please add the signed OB-02 inspection record/).waitFor()
  await switchTo('ebt-ob-chief')
  await openAssigned()
  await btn('OB vehicle readiness').click()
  await page.locator('#return-detail').getByText('OB vehicle readiness').waitFor()
  await page.getByLabel('Departmental results').fill('Both OB vehicles are ready for assignment.')
  await page.getByLabel('Supporting evidence').fill('Signed inspections OB-01-0706 and OB-02-0708.')
  const evidenceBytes = Buffer.from(await (await PDFDocument.create()).save())
  if (!portable) await page.getByLabel('Attach evidence file').setInputFiles({ name:'inspection.pdf',mimeType:'application/pdf',buffer:evidenceBytes })
  await btn('Submit Departmental Results').click()
  await page.getByRole('heading', {name:'Submission 2'}).waitFor()
  await switchTo('ebt-ob-manager')
  await openAssigned()
  await btn('OB vehicle readiness').click()
  await page.locator('#return-detail').getByText('OB vehicle readiness').waitFor()
  if (!portable) {
    const attachment = page.getByRole('link',{name:'inspection.pdf'}).first()
    await attachment.waitFor()
    const response = await context.request.get(new URL((await attachment.getAttribute('href'))!,target).href)
    assert.equal(response.status(),200)
    assert.deepEqual(await response.body(),evidenceBytes)
  }
  await page.getByLabel('Manager findings').fill('Both signed vehicle inspections are on file.')
  await btn('Forward to M&E').click()
  await page.getByText(/Forwarded to M&E by/).first().waitFor()
  await switchTo('reviewer')
  await openAssigned()
  await btn('OB vehicle readiness').click()
  await page.locator('#return-detail').getByText('OB vehicle readiness').waitFor()
  await page.getByLabel('Reviewer note').fill('Inspection references match the fleet register.')
  await btn('Verify & Approve').click()
  await page.getByText('Ready for the monthly board report.').waitFor()
  await page.keyboard.press('Escape')
  await btn('Generate board report').click()
  await report.getByText('Both OB vehicles are ready for assignment.').waitFor()
  await switchTo('coo')
  await openReturns()
  assert.deepEqual(await counts(), ['3','2','1'])
  assert.match(await report.innerText(), /Studio spares delivery/)
  await page.getByLabel('Report snapshot').selectOption('BR-1')
  assert.deepEqual(await counts(), ['3','1','2'])
  await switchTo('manager')
  await btn('Board & Audit Reports').click()
  await page.getByRole('heading',{name:'Board & Audit Reports',exact:true}).waitFor()
  await page.getByLabel('Search workspace',{exact:true}).click()
  await page.getByLabel('Search workspace',{exact:true}).fill('Board register')
  await page.locator('.shell-results').getByRole('button',{name:'Board register'}).click()
  await page
    .getByRole('heading', { level: 1, name: 'Matters Arising', exact: true })
    .waitFor()
  await openReturns()
  await btn('Settings').click()
  await page.getByLabel('Staff search').fill('Engineer')
  await page.getByRole('row').filter({hasText:/Engineer/i}).first().waitFor()
  await openReturns()
  await btn('Manage templates').click()
  await checkLayout('request templates')
  await page.getByLabel('Template name').fill('Engineering return')
  await page.getByLabel('Default request title').fill('Availability summary')
  await page.getByLabel('Default instructions and evidence needed').fill('Attach the log reference.')
  await btn('Save template').click()
  await page.getByText('Request templates saved.', {exact:true}).waitFor()
  await page.keyboard.press('Escape')
  await page.getByLabel('Filter by status').selectOption('Verified')
  await btn('Request an update').click()
  await checkLayout('request form')
  await page.getByLabel('Start from template').selectOption('Engineering return')
  assert.equal(await page.getByLabel('Update requested').inputValue(), 'Availability summary')
  assert.equal(await page.getByLabel('Due date').inputValue(), '2026-07-15')
  await page.getByLabel('Update requested').fill('Transmission uptime')
  await page.getByLabel('Department', { exact: true }).selectOption('EBT OB')
  await page.getByLabel('Due date').fill('2026-07-31')
  await page.getByLabel('Results and evidence needed').fill('Report uptime with the control room log.')
  await btn('Send request').click()
  await page.getByText('RET-4 • Transmission uptime', {exact:false}).waitFor()
  await page.getByLabel('Filter by status').selectOption('Manager review')
  await page.getByText('No requests with this status').waitFor()
  async function delegateNewReturn() {
    await switchTo('ebt-ob-manager')
    await openReturns()
    await page.locator('.rv-table tr').filter({hasText:'Transmission uptime'}).click()
    await btn('Delegate Work').click()
    await page.getByLabel('Assign to',{exact:true}).selectOption('ebt-ob-chief')
    await page.getByLabel('Task instructions').fill('Provide the engineering log.')
    await page.getByLabel('Internal deadline').fill('2026-07-25')
    await btn('Assign task').click()
    await page.getByText('Provide the engineering log.',{exact:true}).first().waitFor()
  }
  await delegateNewReturn()
  await switchTo('ebt-ob-chief')
  await openReturns()
    await page.locator('.rv-table tr').filter({hasText:'Transmission uptime'}).click()
  assert.equal(await page.locator('select').evaluateAll(els=>els.some(e=>e instanceof HTMLSelectElement && e.value==='All statuses')),true)
  await page.getByLabel('Departmental results').fill('99.7% uptime')
  await page.getByLabel('Supporting evidence').fill('Signed log TX-07')
  await btn('Submit Departmental Results').click()
  async function approveEngineeringReturn() {
    await switchTo('ebt-ob-manager')
    await openReturns()
    await page.locator('.rv-table tr').filter({hasText:'Transmission uptime'}).click()
    await page.getByLabel('Manager findings').fill('Checked the engineering log.')
    await btn('Forward to M&E').click()
    await page.getByText('Forwarded to M&E by', {exact:false}).first().waitFor()
  }
  await page.getByRole('heading', { name:'Submission 1' }).waitFor()
  await approveEngineeringReturn()
  await switchTo('reviewer')
  await openReturns()
    await page.locator('.rv-table tr').filter({hasText:'Transmission uptime'}).click()
  await page.getByLabel('Reviewer note').fill('Add the duty supervisor reference.')
  await btn('Request Revision').click()
  await page.getByText('Add the duty supervisor reference.', {exact:false}).first().waitFor()
  await switchTo('head')
  await openReturns()
  await page.getByText('No requests for this month', {exact:true}).waitFor()
  await delegateNewReturn()
  await switchTo('ebt-ob-chief')
  await openReturns()
    await page.locator('.rv-table tr').filter({hasText:'Transmission uptime'}).click()
  assert.equal(await page.getByLabel('Departmental results').inputValue(), '99.7% uptime')
  await page.getByLabel('Supporting evidence').fill('Signed log TX-07, supervisor record S-17')
  await btn('Submit Departmental Results').click()
  await page.getByRole('heading', { name:'Submission 2' }).waitFor()
  await approveEngineeringReturn()
  await switchTo('reviewer')
  await openReturns()
    await page.locator('.rv-table tr').filter({hasText:'Transmission uptime'}).click()
  await page.getByLabel('Reviewer note').fill('Matched to the signed log.')
  await btn('Verify & Approve').click()
  await page.keyboard.press('Escape')
  await btn('Generate board report').click()
  await page.getByRole('heading', { name:'Departmental board report' }).waitFor()
  await report.getByText('99.7% uptime').waitFor()
  await page.emulateMedia({ media:'print' })
  assert.equal(await btn('Generate board report').isVisible(), false)
  assert(await page.locator('.return-report').isVisible())
  await page.emulateMedia({ media:'screen' })
  await checkView('departmental-report')
  await switchTo('coo')
  await openReturns()
  await page.getByRole('heading', { name:'Departmental board report' }).waitFor()
  assert.equal(await btn('Generate board report').count(),0)
  await switchTo('oversea')
  await openReturns()
  await page.getByText('RET-4 • Transmission uptime', {exact:false}).waitFor()
  await btn('Settings').click()
  await page.getByRole('heading', {name:'Settings', exact:true}).waitFor()
  await switchTo('manager')
  await btn('Board & Audit Reports').click()
  await page.getByRole('heading',{name:'Board & Audit Reports',exact:true}).waitFor()
  await page.getByLabel('Search workspace',{exact:true}).click()
  await page.getByLabel('Search workspace',{exact:true}).fill('Board register')
  await page.locator('.shell-results').getByRole('button',{name:'Board register'}).click()
  await checkView('register')
  await page.getByRole('button',{name:/Account options$/}).click()
  assert.deepEqual(await page.getByRole('group',{name:'Account options'}).getByRole('button').allTextContents(),['Help','Sign out'])
  await btn('Help').click()
  await dialog.getByText('Try a resolution from start to finish').waitFor()
  await dialog.getByText(/Nyasha Muchena/).first().waitFor()
  await page.keyboard.press('Escape')
  for(const tab of ['Board','Decision queue','Carry forward','Register'])await btn(tab).click()
  const mark = randomUUID().slice(0, 8)
  const title = 'Review archive access ' + mark
  const action = 'Verify sample access records ' + mark
  const search = page.getByRole('searchbox')
  await switchTo('secretary')
  await openSection('Board register')
  await btn('Upload meeting minutes').click()
  await dialog.getByLabel('Meeting name', {exact:true}).fill('Broadcast oversight')
  await dialog.getByLabel('Date of meeting', {exact:true}).fill('2026-07-07')
  const minutesLines=['Minute 4: Access controls','Matter: Archive access needs review.','Resolution: Check the signed access list.']
  const file=portable ? {name:'oversight.txt',mimeType:'text/plain',buffer:Buffer.from(minutesLines.join('\n'))}
    : {name:'oversight.docx',mimeType:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',buffer:Buffer.from(zipSync({
      'word/document.xml':strToU8('<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'+minutesLines.map(line=>'<w:p><w:r><w:t>'+line+'</w:t></w:r></w:p>').join('')+'</w:body></w:document>')
    }))}
  await dialog.getByLabel(portable ? 'Upload minutes as a text file' : 'Upload meeting document').setInputFiles(file)
  await btn('Send minutes and record a matter').click()
  await dialog.getByLabel('Matter at hand', {exact:true}).waitFor()
  assert.equal(await dialog.getByLabel('Meeting', {exact:true}).inputValue(), 'Broadcast oversight')
  assert.equal(await dialog.getByLabel('Meeting date', {exact:true}).inputValue(), '2026-07-07')
  assert.notEqual(await dialog.getByLabel('Source meeting minutes').inputValue(),'')
  await dialog.getByLabel('Review a suggested matter and resolution').selectOption('0')
  assert.equal(await dialog.getByLabel('Matter at hand',{exact:true}).inputValue(),'Archive access needs review.')
  assert.equal(await dialog.getByLabel('Resolution',{exact:true}).inputValue(),'Check the signed access list.')
  assert.equal(await dialog.getByLabel('Accountable owner').inputValue(),'')
  await checkLayout('resolution form')
  await dialog.getByLabel('Matter at hand', { exact: true }).fill(title)
  await dialog
    .getByLabel('Originating body', { exact: true })
    .selectOption('Board')
  await dialog
    .getByLabel('Meeting', { exact: true })
    .fill('Broadcast oversight')
  await dialog
    .getByLabel('Minute or agenda reference', { exact: true })
    .fill('DEMO-' + mark)
  await dialog.getByLabel('Meeting date', { exact: true }).fill('2026-07-07')
  await dialog
    .getByLabel('Visible to', { exact: true })
    .selectOption('Board only')
  await dialog
    .getByLabel('Resolution', { exact: true })
    .fill('Inspect the sample archive log and confirm access against the roll.')
  await dialog
    .getByLabel('Expected outcome', { exact: true })
    .fill('The internal sample review is complete.')
  await dialog.getByLabel('Risk', { exact: true }).selectOption('High')
  await dialog.getByLabel('Priority', { exact: true }).selectOption('Urgent')
  await dialog.getByLabel('Action title', { exact: true }).fill(action)
  await dialog
    .getByLabel('Accountable owner', { exact: true })
    .selectOption({label:'Tariro Chikonde · HR'})
  await dialog.getByLabel('Deadline', { exact: true }).fill('2026-07-24')
  await dialog
    .getByLabel('Means of verification', { exact: true })
    .fill('Dated reviewer initials against the fictional sample.')
  await btn('Save matter').click()
  await dialog.waitFor({ state: 'hidden' })
  async function openRecord() {
    await openSection('Board register')
    await search.fill(title)
    await btn(title).press('Enter')
    await dialog.waitFor()
  }
  async function openAction() {
    await openRecord()
    await dialog.getByRole('button', { name: action, exact: true }).click()
  }
  async function finish(label: string) {
    await dialog.getByRole('button', { name: label, exact: true }).click()
    await dialog.waitFor({ state: 'hidden' })
  }
  await switchTo('hr')
  await openAssigned()
  await checkLayout('my work')
  await btn(action).click()
  await dialog.getByRole('heading',{name:title}).waitFor()
  await page.keyboard.press('Escape')
  await switchTo('secretary')
  await openRecord()
  await checkView('matter')
  await page.keyboard.press('Escape')
  await dialog.waitFor({ state: 'hidden' })
  await switchTo('member')
  await openSection('Board register')
  await search.fill(title)
  assert.equal(
    await btn(title).count(),
    0,
    'Board-only matter leaked into a committee register',
  )
  await switchTo('chair')
  await openAction()
  assert.equal(
    await dialog.getByRole('button', { name: 'Approve closure' }).count(),
    0,
  )
  await page.keyboard.press('Escape')
  for (const accept of [false, true]) {
    await switchTo('hr')
    await openAction()
    await dialog
      .getByLabel('Management comment', { exact: true })
      .fill('Sample reviewed against the roll.')
    await dialog
      .getByLabel('Evidence reference', { exact: true })
      .fill(accept ? 'SAMPLE-B' : 'SAMPLE-A')
    await finish('Submit proof')
    await switchTo('reviewer')
    await openAction()
    await dialog
      .getByLabel('Review comment', { exact: true })
      .fill(
        accept
          ? 'Signed copy confirms the check.'
          : 'Please supply the signed copy.',
      )
    await finish(accept ? 'Verify action' : 'Return action')
  }
  await switchTo('chair')
  await page.getByRole('button',{name:/^My Action Queue/}).click()
  await page.locator('.aq-list article').filter({hasText:title}).getByRole('button',{name:'Decide closure',exact:true}).click()
  await dialog
    .getByLabel('Closure decision', { exact: true })
    .fill('Proof accepted and closure recorded in the July meeting.')
  await finish('Approve closure')
  await switchTo('secretary')
  await openRecord()
  await dialog.getByLabel('Closing meeting and minute reference').fill('July Board meeting, minute 12')
  await dialog.getByLabel('Minuted closure decision').fill('The Board accepted the verified result.')
  await finish('Record formal closure')
  await page.reload()
  await openSection('Board register')
  await search.fill(title)
  const row = page.getByRole('row').filter({ has: btn(title) })
  await row.getByText('Closed', { exact: true }).waitFor()
  await btn('Meetings & Decisions').click()
  await page.getByText('Meeting minutes & captured snapshots', {exact:true}).click()
  await page.getByText('Send meeting minutes',{exact:true}).click()
  await checkLayout('meeting minutes form')
  await page.getByLabel('Meeting',{exact:true}).selectOption({label:'2026-07-07 · Broadcast oversight'})
  await btn('Capture snapshot').click()
  for(const format of ['PDF','Excel']){
    const downloaded=page.waitForEvent('download')
    await btn('Download '+format).click()
    const download=await downloaded
    assert.equal(await download.failure(),null)
    const data=await readFile((await download.path())!)
    if(format==='PDF')assert((await PDFDocument.load(data)).getPageCount()>0)
    else{
      const sheet=strFromU8(unzipSync(data)['xl/worksheets/sheet1.xml'])
      for(const value of [title,'Tariro Chikonde','Rumbidzai Mavhunga','Closed'])assert(sheet.includes(value),value)
    }
  }
  console.log('My work, register views, guided help, meeting snapshot, PDF and Excel downloads passed.')
  await switchTo('admin')
  await openSection('Configuration Studio')
  await page
    .getByRole('heading', { level: 1, name: 'Configuration Studio' })
    .waitFor()
  await checkView('configuration')
  await page.getByLabel('Starter pack', { exact: true }).selectOption('review')
  await btn('Save draft').click()
  await page
    .getByLabel('Publication reason', { exact: true })
    .fill('Demonstrate a committee review register.')
  await btn('Publish version').click()
  await switchTo('secretary')
  await openSection('Review findings')
  await page
    .getByRole('heading', { level: 1, name: 'Review findings' })
    .waitFor()
  await btn('Record finding').click()
  await dialog.getByLabel('Review area', { exact: true }).waitFor()
  await dialog.getByLabel('Sample size', { exact: true }).waitFor()
  await page.keyboard.press('Escape')
  await switchTo('admin')
  await openSection('Configuration Studio')
  await page
    .getByLabel('Publication reason', { exact: true })
    .fill('Resume the Board register.')
  const restore = btn('Restore version 1')
  if (!(await restore.isVisible()))
    await page.getByText('Version history', { exact: true }).click()
  await restore.click()
  await switchTo('manager')
  await btn('Board & Audit Reports').click()
  await page.getByRole('heading',{name:'Board & Audit Reports',exact:true}).waitFor()
  await page.getByLabel('Search workspace',{exact:true}).click()
  await page.getByLabel('Search workspace',{exact:true}).fill('Board register')
  await page.locator('.shell-results').getByRole('button',{name:'Board register'}).click()
  await page
    .getByRole('heading', { level: 1, name: 'Matters Arising' })
    .waitFor()
  await page.getByRole('link',{name:'Activities & Issues',exact:true}).click()
  assert.equal(new URLSearchParams(portable ? new URL(page.url()).hash.slice(2) : new URL(page.url()).search).get('tab'),'projects')
  assert.deepEqual(await page.evaluate(()=>['.mod-sidebar','.mod-header','.mod-main'].map(selector=>
    getComputedStyle(document.querySelector(selector)!).backgroundColor
  )),['rgb(255, 255, 255)','rgb(248, 250, 252)','rgb(248, 248, 248)'])
  await page.locator('.mod-sidebar').getByRole('img',{name:'Zimbabwe Broadcasting Corporation'}).waitFor()
  const sidebar = page.locator('.mod-sidebar')
  assert.equal((await sidebar.boundingBox())?.width, 256)
  const activeLink = sidebar.getByRole('link', {name:'Activities & Issues'})
  const railBounds = await sidebar.boundingBox()
  const toggle = btn('Toggle sidebar')
  const toggleBounds = await toggle.boundingBox()
  assert.deepEqual(await toggle.evaluate(el => {
    const style = getComputedStyle(el)
    return [el.clientWidth, el.clientHeight, style.borderRadius, style.backgroundColor]
  }), [44, 44, '50%', 'rgb(239, 239, 239)'])
  const logo = await sidebar.locator('.shell-identity img').boundingBox()
  assert(railBounds && toggleBounds && logo)
  assert(Math.abs(logo.y + logo.height / 2 - toggleBounds.y - toggleBounds.height / 2) < 1)
  assert(Math.abs(railBounds.x + railBounds.width - toggleBounds.x - toggleBounds.width - 17) < 1)
  const profile = sidebar.locator('.shell-profile')
  const name = await profile.locator('.mod-role b').boundingBox()
  const role = await profile.locator('.mod-role small').boundingBox()
  const footer = await profile.boundingBox()
  assert(name && role && Math.abs(name.x - role.x) < 1 && role.y >= name.y + name.height)
  assert(footer && Math.abs(railBounds.y + railBounds.height - footer.y - footer.height - 16) < 1)
  assert.equal(await activeLink.evaluate(el => getComputedStyle(el).borderRadius), '8px')
  await page.getByRole('button', {name: /^Notifications/}).click()
  await page.getByRole('dialog',{name:'Notifications'}).waitFor()
  await page.keyboard.press('Escape')
  const rail=page.getByRole('navigation',{name:'Primary'})
  assert.equal(await rail.locator('a,button').first().getAttribute('aria-label'),'Activities & Issues')
  const nextLink = rail.getByRole('button', {name:/^My Action Queue/})
  await nextLink.hover()
  const firstRow = await activeLink.boundingBox()
  const secondRow = await nextLink.boundingBox()
  assert(firstRow && secondRow && firstRow.height === 44 && secondRow.height === 44)
  assert.equal(secondRow.y - firstRow.y - firstRow.height, 4)
  assert.equal(await nextLink.evaluate(el => getComputedStyle(el).borderRadius), '10px')
  await page.keyboard.press('Control+k')
  const workspaceSearch = page.getByLabel('Search workspace', {exact:true})
  await workspaceSearch.fill('Pockets Hill')
  await page.locator('.shell-results').getByText(/Pockets Hill/).first().waitFor()
  await workspaceSearch.fill('')
  await page.keyboard.press('Escape')
  await btn('Toggle sidebar').click()
  await page.waitForFunction(() => document.querySelector('.mod-sidebar')?.getBoundingClientRect().width === 72)
  assert(await activeLink.isVisible())
  await activeLink.hover()
  await sidebar.locator('.shell-tip').getByText('Activities & Issues').waitFor()
  const panel = toggle.locator('svg')
  assert.equal(await panel.evaluate(el => getComputedStyle(el).opacity), '0')
  await toggle.hover()
  assert.equal(await panel.evaluate(el => getComputedStyle(el).opacity), '1')
  assert.equal(await toggle.locator('img').evaluate(el => getComputedStyle(el).opacity), '0')
  await btn('Toggle sidebar').click()
  await page.waitForFunction(() => document.querySelector('.mod-sidebar')?.getBoundingClientRect().width === 256)
  async function choose(label:string,value:string){
    await page.getByRole('button',{name:label,exact:true}).click()
    await page.getByRole('listbox',{name:label,exact:true}).locator('[data-value="'+value+'"]').click()
  }
  await checkLayout('activities project cards')
  await choose('Strategic pillar','Transmission Infrastructure')
  const portfolioTotal = page.locator('.register-kpis > div').filter({has:page.getByText('Portfolio Projects',{exact:true})})
  assert.equal(await portfolioTotal.locator('dd').first().innerText(), String(await page.locator('.register-card').count()))
  await page.getByRole('button',{name:'View Details',exact:true}).click()
  await dialog.getByRole('heading',{name:'Provincial delivery'}).waitFor()
  const modalBounds=await dialog.boundingBox()
  assert(modalBounds && Math.abs(modalBounds.x+modalBounds.width/2-720)<3,'project dialog centred')
  await dialog.getByRole('tab',{name:'Checkpoint Calendar'}).click()
  await page.setViewportSize({width:390,height:844})
  const calendarDialog=page.getByRole('dialog',{name:/Nationwide/i})
  const checkpoint=calendarDialog.locator('.zc-grid .zc-item').first()
  await checkpoint.click()
  const popover=page.getByRole('dialog',{name:/^Checkpoint:/})
  await popover.getByText('Project window',{exact:true}).waitFor()
  const popBounds=await popover.boundingBox()
  assert(popBounds && popBounds.x>=0 && popBounds.x+popBounds.width<=391)
  await page.keyboard.press('Escape')
  await popover.waitFor({state:'hidden'})
  await calendarDialog.getByRole('button',{name:'Next month'}).click()
  await page.setViewportSize({width:1440,height:960})
  await page.keyboard.press('Escape')
  await page.getByRole('link',{name:/^Arising Matters [0-9]+$/}).click()
  assert.equal(new URLSearchParams(portable ? new URL(page.url()).hash.slice(2) : new URL(page.url()).search).get('tab'),'matters')
  await page.goBack()
  await btn('Create New Project').waitFor()
  await page.goForward()
  await btn('Log Arising Matter').waitFor()
  await page.reload()
  await btn('Log Arising Matter').waitFor()
  await choose('Severity','Critical')
  const criticalTotal = page.locator('.register-kpis > div').filter({has:page.getByText('Critical',{exact:true})})
  assert.equal(await criticalTotal.locator('dd').first().innerText(), String(await page.locator('.register-card').count()))
  await page.getByRole('button',{name:/^ESC-1 .*Montrose/}).click()
  await dialog.getByText('Backup generator failed',{exact:true}).waitFor()
  await page.keyboard.press('Escape')
  await checkLayout('activities arising matters register')
  await btn('Log Arising Matter').click()
  await checkLayout('matter creation wizard')
  await dialog.getByLabel('Matter title').fill('Transmission fault')
  await choose('Strategic pillar','RBM 3 - Transmission Infrastructure')
  await choose('Directorate','Transmission/Engineering')
  await choose('Category','Technical Fault')
  await choose('Province','Harare')
  await dialog.getByLabel('Station / affected service').fill('Studio')
  await dialog.getByRole('radio',{name:'Critical',exact:true}).check()
  await btn('Next →').click()
  await dialog.getByLabel('Immediate action taken').fill('Test backup')
  await dialog.getByLabel('Immediate operational impact').fill('Backup link interrupted')
  await choose('Source','Operational / Field Report')
  await choose('Assigned officer','ebt-ob-owner')
  await choose('Escalation sponsor','ceo')
  await dialog.getByLabel('Incident date').fill('2027-01-01')
  await dialog.getByLabel('Resolution deadline').fill('2027-01-15')
  await btn('Next →').click()
  if(portable) await btn('Skip & Submit Matter').click()
  else {
    await dialog.getByLabel('Attach evidence file').setInputFiles({name:'fault-inspection.pdf',mimeType:'application/pdf',buffer:evidenceBytes})
    await btn('Submit Matter').click()
  }
  await dialog.getByRole('heading',{name:'Arising Matter Logged Successfully!'}).waitFor()
  await btn('View Matter Details').click()
  if(!portable)await dialog.getByRole('link',{name:'fault-inspection.pdf'}).waitFor()
  await dialog.getByRole('button',{name:'Create New Project'}).click()
  await checkLayout('project creation wizard')
  await dialog.getByLabel('Project title').fill('OB renewal programme')
  await choose('Strategic pillar','RBM 3 - Transmission Infrastructure')
  await choose('Province','National')
  await dialog.getByLabel('Station / site',{exact:true}).fill('Pockets Hill')
  await btn('Next →').click()
  await choose('Assigned project officer','ebt-ob-manager')
  await choose('Approving sponsor','finance-head')
  await dialog.getByLabel('Start date').fill('2027-01-01')
  await dialog.getByLabel('Target completion date').fill('2027-06-30')
  await dialog.getByLabel('Total approved CapEx (USD)').fill('25000')
  await btn('Next →').click()
  await btn('Skip this step').click()
  await dialog.getByLabel('Deliverable title').fill('Backup links installed')
  await dialog.getByLabel('Checkpoint due').fill('2027-05-01')
  await dialog.getByRole('button',{name:'Auto-Balance 100%'}).click()
  await btn('Create Project').click()
  await dialog.getByRole('heading',{name:'Project Created Successfully!'}).waitFor()
  await finish('Done')
  await switchTo('finance-head')
  await openAssigned()
  await btn('OB renewal programme').click()
  await dialog.getByText('Approve proposal',{exact:true}).first().click()
  const approval=page.getByRole('dialog',{name:'Approve proposal',exact:true})
  await approval.getByLabel('Decision or reason').fill('Approved for delivery')
  await approval.getByRole('button',{name:'Approve proposal'}).click()
  await dialog.locator('.pf-kicker').getByText(/^(On Track|Delayed)$/).waitFor()
  await page.keyboard.press('Escape')
  await switchTo('manager')
  await page.getByLabel('Search workspace',{exact:true}).fill('Work overview');await page.locator('.shell-results').getByRole('button',{name:'Work overview'}).click()
  await page.getByRole('heading',{name:'Project portfolio'}).waitFor()
  await checkLayout('work management overview')
  assert.deepEqual(errors, [])
  console.log(
    'Matters Arising register, creation, scope, returned proof, acceptance, Chair closure, persistence, starter pack change and rollback passed in ' +
      (portable ? 'portable' : 'service') +
      ' mode.',
  )
} finally {
  await browser.close()
}
