import { expect, test } from './fixtures'

test('a fresh start shows the logo and the makers, then the app; a refresh does not wait', async ({ page }) => {
  await page.goto('/')
  const splash = page.locator('#splash')
  await expect(splash.getByText('Inverted FullStack')).toBeVisible()
  await expect(splash).toHaveCount(0, { timeout: 4000 })
  // Slower than SLOW would show it; a normal refresh never does.
  await page.reload()
  await expect(splash).toHaveCount(0, { timeout: 1200 })
})

test('a tap skips it', async ({ page }) => {
  await page.goto('/')
  const from = Date.now()
  await expect(page.locator('main')).toBeAttached()
  await page.locator('#splash').click({ position: { x: 40, y: 40 } })
  await expect(page.locator('#splash')).toHaveCount(0)
  expect(Date.now() - from).toBeLessThan(1300)
})

test('an invite never waits for it', async ({ page }) => {
  await page.goto('/join/none')
  await expect(page.locator('main')).toBeAttached()
  await expect(page.locator('#splash')).toHaveCount(0, { timeout: 700 })
})

test('it stays while the app is loading, and is still under reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  let answer = () => {}
  const held = new Promise<void>((go) => (answer = go))
  await page.route('**/api/me', async (route) => {
    await held
    await route.continue()
  })
  await page.goto('/')
  await page.waitForTimeout(2000)
  await expect(page.locator('#splash')).toBeVisible()
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0)
  answer()
  await expect(page.locator('#splash')).toHaveCount(0, { timeout: 1500 })
})

test('on a laptop it is inside the phone frame, not around it', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } })
  const page = await context.newPage()
  await page.goto('/', { waitUntil: 'commit' })
  await expect(page.frameLocator('iframe').locator('#splash')).toBeVisible()
  await expect(page.locator('#splash')).toHaveCount(0)
  await expect(page.frameLocator('iframe').locator('#splash')).toHaveCount(0, { timeout: 4000 })
  await context.close()
})
