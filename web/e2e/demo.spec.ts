/**
 * T12 in the browser. data-testids:
 *   demo.start   "Try the demo" on every signed-out screen; the language list comes next
 *   demo.label   "Sample data", on every screen of a sandbox
 *   demo.four_pm, demo.next_day, demo.saturday   the controls
 *   demo.nudge   the lock-screen nudge after "4 pm"; a tap opens the camera
 */
import type { Page } from '@playwright/test'
import { newBrowser, send } from './fixtures'
import { expect, get, readable, sized, test } from './helpers'

async function enter(page: Page) {
  await page.goto('/')
  await expect(page.getByTestId('demo.start')).toBeVisible()
  await page.getByTestId('demo.start').click()
  await expect.poll(async () => (await page.request.get('/api/me')).status(), { timeout: 30000 }).toBe(200)
  await send(page, 'patch', '/me', { setup_done: true, name: 'Guest', lang: 'en' })
  await page.evaluate(() => localStorage.setItem('koodu_lang', 'en'))
  await page.goto('/')
  await expect(page.getByTestId('core.group')).toHaveCount(4)
}

test('R30 try the demo: labelled everywhere, with four sample groups', async ({ browser }) => {
  const { context, page } = await newBrowser(browser)
  await page.goto('/')
  await expect(page.getByTestId('demo.start')).toHaveText('Try the demo')
  await enter(page)
  for (const name of ['Namma Veedu', 'VIT Room 204', 'Sunday Cousins', 'Shutter Squad'])
    await expect(page.locator('main')).toContainText(name)
  const [group] = await get(page, '/groups')
  for (const path of ['/', `/g/${group.id}`, `/g/${group.id}/snaps`, '/camera', '/stories', '/settings']) {
    await page.goto(path)
    await expect(page.getByTestId('demo.label'), path).toBeVisible()
    await expect(page.getByTestId('demo.label')).toContainText('Sample data')
  }
  await page.goto('/')
  await expect(page.getByTestId('demo.four_pm')).toBeVisible()
  await readable(page)
  await context.close()
})

test('R30 real people never see the label or the controls', async ({ people }) => {
  const [{ page }] = people
  for (const path of ['/', '/settings']) {
    await page.goto(path)
    await expect(page.getByTestId('dock.moments')).toBeVisible()
    for (const id of ['demo.label', 'demo.four_pm', 'demo.next_day', 'demo.saturday', 'demo.start'])
      await expect(page.getByTestId(id)).toHaveCount(0)
  }
})

test('R30 R23 the controls: 4 pm, next day and Saturday', async ({ browser }) => {
  test.setTimeout(150000)
  const { context, page } = await newBrowser(browser)
  await enter(page)
  const now = async () => new Date((await get(page, '/sync')).world.now).getTime() + 5.5 * 3600000
  await page.getByTestId('demo.four_pm').click()
  await expect(page.getByTestId('demo.nudge')).toBeVisible()
  expect(new Date(await now()).getUTCHours()).toBe(16)
  await page.getByTestId('demo.nudge').click()
  await expect(page.getByTestId('photos.camera')).toBeVisible()
  await page.getByRole('button', { name: 'Close the camera' }).click()
  await expect(page.getByTestId('photos.pile').first()).toBeVisible({ timeout: 60000 }) // they land by themselves

  const day = Math.floor((await now()) / 86400000)
  await page.getByTestId('demo.next_day').click()
  await expect.poll(async () => Math.floor((await now()) / 86400000)).toBe(day + 1)
  await page.goto('/')
  await page.getByTestId('demo.saturday').click()
  await expect.poll(async () => new Date(await now()).getUTCDay()).toBe(6)
  const family = (await get(page, '/groups')).find((g: any) => g.name === 'Namma Veedu')
  expect(family.wrapped_ready).toBe(true)
  await context.close()
})

test('R29 sizes: home in the sandbox, with the controls', async ({ browser }) => {
  const { context, page } = await newBrowser(browser)
  await enter(page)
  await expect(page.getByTestId('demo.four_pm')).toBeVisible()
  await sized(page)
  await context.close()
})
