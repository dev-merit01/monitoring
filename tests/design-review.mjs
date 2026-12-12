import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright'
import AxeBuilder from '@axe-core/playwright'

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
})
try {
  for (const width of [1440, 1024, 390]) {
    const context = await browser.newContext({
      viewport: { width, height: 850 },
    })
    const page = await context.newPage()
    await page.goto(pathToFileURL(resolve('design/register-review.html')).href)
    assert.equal(await page.locator('tbody tr').count(), 6)
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      true,
    )
    for (const screen of ['register', 'detail']) {
      if (screen === 'detail')
        await page
          .getByRole('button', {
            name: 'Reconcile the transmitter maintenance register',
          })
          .press('Enter')
      const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
        .analyze()
      assert.deepEqual(
        results.violations.map((v) => v.id),
        [],
        screen + ' at ' + width,
      )
      if (process.env.SHOTS) {
        await mkdir(process.env.SHOTS, { recursive: true })
        await page.screenshot({
          path: resolve(process.env.SHOTS, screen + '-' + width + '.png'),
        })
      }
    }
    await page.keyboard.press('Escape')
    assert.equal(await page.getByRole('dialog').count(), 0)
    await page.getByRole('button', { name: 'Overdue', exact: true }).click()
    assert.equal(await page.locator('tbody tr').count(), 2)
    await page.getByRole('searchbox').fill('archive')
    assert.equal(await page.locator('tbody tr').count(), 1)
    await context.close()
    console.log('Passed review at width', width)
  }
} finally {
  await browser.close()
}
