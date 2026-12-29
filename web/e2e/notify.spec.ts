/**
 * T9 in the browser. data-testids:
 *   notify.ask           the question after the first photo, with notify.allow and notify.later
 *   notify.pref-<kind>   a checkbox or switch in Settings for each kind of GET /push/prefs
 * The 4 pm camera is the ordinary one (photos.camera); closing it skips the day.
 * Headless Chromium refuses notifications, so the browser's own question is played here.
 */
import type { Page } from '@playwright/test'
import { newBrowser, newHandle, PIN, send, type Person } from './fixtures'
import { at, expect, get, groupOf, readable, rows, setClock, share, sized, test } from './helpers'

const subscription = {
  endpoint: 'http://127.0.0.1:9/push/browser',
  keys: {
    p256dh: 'BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM',
    auth: 'tBHItJI5svbpez7KI4CCXg',
  },
}

/** A browser whose person will answer the permission question like this. */
async function answering(page: Page, answer: 'granted' | 'denied') {
  await page.addInitScript(
    ({ answer, subscription }) => {
      const state = () => localStorage.getItem('test_permission') ?? 'default'
      Object.defineProperty(Notification, 'permission', { configurable: true, get: state })
      Notification.requestPermission = async () => {
        localStorage.setItem('test_asked', String(Number(localStorage.getItem('test_asked') ?? 0) + 1))
        localStorage.setItem('test_permission', answer)
        return answer
      }
      const made = { ...subscription, expirationTime: null, toJSON: () => subscription, unsubscribe: async () => true }
      let current: unknown = null
      PushManager.prototype.subscribe = async () => (current = made) as never
      PushManager.prototype.getSubscription = async () => current as never
    },
    { answer, subscription },
  )
}
const asked = (page: Page) => page.evaluate(() => Number(localStorage.getItem('test_asked') ?? 0))

async function takePhoto(page: Page, kind: 'snap' | 'moment' = 'snap') {
  await page.goto('/moments/new')
  await share(page, { kind })
}

test('R22 permission is asked after the first photo, not before', async ({ people }) => {
  const [{ page, id }] = people
  await groupOf(people)
  await answering(page, 'granted')
  await page.goto('/')
  await expect(page.getByTestId('core.group')).toBeVisible()
  await expect(page.getByTestId('notify.ask')).toHaveCount(0)
  await takePhoto(page)
  await expect(page.getByTestId('notify.ask')).toBeVisible()
  expect(await asked(page)).toBe(0) // the browser's question comes only after our own
  await readable(page)
  await page.getByTestId('notify.allow').click()
  await expect
    .poll(() => rows('SELECT endpoint FROM push_sub WHERE user_id = ?', id))
    .toEqual([{ endpoint: subscription.endpoint }])
  await expect(page.getByTestId('notify.ask')).toHaveCount(0)
})

test('R22 a scene is a first photo too', async ({ people }) => {
  const [{ page }] = people
  await groupOf(people)
  await answering(page, 'granted')
  await takePhoto(page, 'moment')
  await expect(page.getByTestId('moments.done')).toBeVisible()
  await expect(page.getByTestId('notify.ask')).toBeVisible()
})

test('R22 refused once, never asked again', async ({ people }) => {
  const [{ page }] = people
  await groupOf(people)
  await answering(page, 'denied')
  await takePhoto(page)
  await page.getByTestId('notify.allow').click()
  await expect.poll(() => asked(page)).toBe(1)
  await expect(page.getByTestId('notify.ask')).toHaveCount(0)
  await takePhoto(page)
  await page.waitForTimeout(8000) // the question would come 5.5 seconds after the photo
  await expect(page.getByTestId('notify.ask')).toHaveCount(0)
  expect(await asked(page)).toBe(1)
})

test('R22 on an iPhone it first explains Add to Home Screen', async ({ browser }) => {
  const context = await browser.newContext({
    userAgent:
      'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1',
  })
  await context.addInitScript(() => {
    localStorage.setItem('koodu_lang', 'en')
    // Safari has neither until the app is on the Home Screen.
    delete (window as any).Notification
    delete (window as any).PushManager
  })
  const page = await context.newPage()
  const me = await send(page, 'post', '/auth/signup', { handle: newHandle(), pin: PIN, adult: true })
  await send(page, 'patch', '/me', { setup_done: true, name: 'Asha' })
  await groupOf([{ context, page, id: me.id, handle: me.handle } as Person])
  await takePhoto(page)
  await expect(page.getByTestId('notify.ask')).toContainText('Add to Home Screen')
  await context.close()
})

test('R22 each kind has its own switch', async ({ people }) => {
  const [{ page }] = people
  await page.goto('/settings')
  for (const kind of ['chai', 'snap', 'call', 'elder', 'wrapped', 'stage', 'question', 'spark'])
    await expect(page.getByTestId(`notify.pref-${kind}`)).toBeChecked()
  await page.getByTestId('notify.pref-chai').click()
  await expect.poll(async () => (await get(page, '/push/prefs')).chai).toBe(false)
  expect((await get(page, '/push/prefs')).snap).toBe(true)
  await page.reload()
  await expect(page.getByTestId('notify.pref-chai')).not.toBeChecked()
  await readable(page)
})

test('R29 sizes: the question', async ({ people }) => {
  const [{ page }] = people
  await groupOf(people)
  await answering(page, 'granted')
  await takePhoto(page)
  await expect(page.getByTestId('notify.ask')).toBeVisible()
  await sized(page)
})

test('R23 at four the open app shows the camera, once, and skipping records nothing', async ({ people }) => {
  const [{ page, id }] = people
  await groupOf(people)
  await page.goto('/')
  await expect(page.getByTestId('core.group')).toBeVisible()
  await expect(page.getByTestId('photos.camera')).toHaveCount(0)
  await setClock(page, at(0, '16:00'))
  await expect(page.getByTestId('photos.camera')).toBeVisible({ timeout: 40000 })
  await page.getByRole('button', { name: 'Close the camera' }).click()
  await expect(page.getByTestId('photos.camera')).toHaveCount(0)
  expect(rows('SELECT id FROM photo WHERE owner_id = ?', id)).toEqual([])
  await page.goto('/')
  await expect(page.getByTestId('core.group')).toBeVisible()
  await page.waitForTimeout(17000) // past the next poll
  await expect(page.getByTestId('photos.camera')).toHaveCount(0)
  await expect(page.locator('body')).not.toContainText(/skipped|missed/i)
})

test('R23 what opens the app at another time is not the four o’clock camera', async ({ browser }) => {
  const { context, page } = await newBrowser(browser)
  await send(page, 'post', '/auth/signup', { handle: newHandle(), pin: PIN, adult: true })
  await send(page, 'patch', '/me', { setup_done: true, name: 'Asha' })
  await page.goto('/settings')
  await expect(page.getByTestId('notify.pref-chai')).toBeVisible()
  await setClock(page, at(0, '17:05'))
  await page.waitForTimeout(17000)
  await expect(page.getByTestId('photos.camera')).toHaveCount(0)
  await context.close()
})
