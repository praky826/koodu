import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { expect, newBrowser, newHandle, PIN, send, test } from './fixtures'

/** Sign up with the real form. Returns once the server has answered. */
async function signUpByForm(page: Page) {
  await page.getByLabel('Handle').fill(newHandle())
  await page.getByLabel('6-digit PIN').fill(PIN)
  await page.getByLabel('I am 18 or older').check()
  const done = page.waitForResponse((r) => r.url().endsWith('/api/auth/signup'))
  await page.getByRole('button', { name: 'Create account', exact: true }).click()
  expect((await done).status()).toBe(200)
}

test('R4 two browsers: one makes a group, the other joins by link, the count updates live', async ({
  browser,
}) => {
  const amma = await newBrowser(browser)
  const appa = await newBrowser(browser)
  await amma.page.goto('/')
  await signUpByForm(amma.page)
  // Once the setup feature exists a new account is asked to set up first.
  await send(amma.page, 'patch', '/me', { setup_done: true })
  await amma.page.goto('/')
  await amma.page.getByRole('button', { name: 'New group' }).click()
  await amma.page.getByLabel('Group name').fill('Family')
  await amma.page.getByRole('button', { name: 'Create', exact: true }).click()
  await expect(amma.page.getByRole('heading', { name: 'Family' })).toBeVisible()
  await expect(amma.page.getByTestId('core.count')).toHaveText('People: 1')

  await amma.page.getByRole('button', { name: 'Invite' }).click()
  await amma.page.getByRole('button', { name: 'Get a link' }).click()
  const link = await amma.page.getByTestId('core.invite-url').inputValue()
  expect(link).toMatch(/\/join\/[\w-]+$/)
  await amma.page.getByRole('button', { name: 'Close' }).click()

  await appa.page.goto(link)
  await expect(appa.page.getByText('invited you to Family')).toBeVisible()
  await signUpByForm(appa.page)
  await send(appa.page, 'patch', '/me', { setup_done: true })
  if (!/\/g\//.test(appa.page.url())) await appa.page.goto(link)
  await expect(appa.page).toHaveURL(/\/g\/\w+$/)
  await expect(appa.page.getByTestId('core.count')).toHaveText('People: 2')

  // No reload, and sooner than the 15 s poll: this came through the stream.
  await expect(amma.page.getByTestId('core.count')).toHaveText('People: 2', { timeout: 8000 })
  await expect(amma.page.getByTestId('core.member')).toHaveCount(2)
  await amma.page.getByRole('button', { name: 'Back' }).click()
  await expect(amma.page.getByTestId('core.group')).toContainText('People: 2')
  await amma.context.close()
  await appa.context.close()
})

test('R4 a link that does not work says so, signed out and signed in', async ({ browser, people }) => {
  const stranger = await newBrowser(browser)
  await stranger.page.goto('/join/not-a-real-link')
  await expect(stranger.page.getByText('No group found for that link')).toBeVisible()
  await stranger.context.close()

  const [asha] = people
  await asha.page.goto('/')
  await asha.page.getByRole('button', { name: 'Join with a link' }).click()
  await asha.page.getByLabel('Paste the link').fill('https://example.com/elsewhere')
  await asha.page.getByRole('button', { name: 'Join', exact: true }).click()
  await expect(asha.page.getByRole('alert')).toHaveText('No group found for that link')
  await asha.page.goto('/join/not-a-real-link')
  await expect(asha.page.getByRole('alert')).toHaveText('No group found for that link')
})

test('R3 sign out, sign in again, and a wrong PIN is refused', async ({ people }) => {
  const [{ page, handle }] = people
  await page.goto('/settings')
  await page.getByRole('button', { name: 'Sign out' }).click()
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await page.getByLabel('Handle').fill(handle)
  await page.getByLabel('6-digit PIN').fill('000000')
  await page.getByRole('button', { name: 'Sign in', exact: true }).first().click()
  await expect(page.getByRole('alert')).toHaveText('Wrong handle or PIN.')
  await page.getByLabel('6-digit PIN').fill(PIN)
  await page.getByRole('button', { name: 'Sign in', exact: true }).first().click()
  await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible()
})

/** R29: our own controls are 56 px or more, text 18 px or more, contrast passes,
 *  and nothing scrolls sideways at 200% text. */
async function accessible(page: Page) {
  const small = await page.evaluate(() => {
    const out: string[] = []
    const shown = (el: Element) => el.getClientRects().length > 0
    for (const el of document.querySelectorAll('.btn, .round, .tabs a, a.row, .tick, input:not([type=checkbox]):not([type=radio])')) {
      const box = el.getBoundingClientRect()
      if (shown(el) && (box.height < 55.5 || box.width < 55.5)) out.push(`target ${el.outerHTML.slice(0, 80)}`)
    }
    for (const el of document.querySelectorAll('body, p, span, label, button, a, h1, h2, b, input, li')) {
      if (shown(el) && parseFloat(getComputedStyle(el).fontSize) < 18) out.push(`text ${el.outerHTML.slice(0, 80)}`)
    }
    return out
  })
  expect(small).toEqual([])
  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()
  expect(axe.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' ')}`)).toEqual([])
  await page.evaluate(() => (document.documentElement.style.fontSize = '200%'))
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(overflow).toBeLessThanOrEqual(0)
  await page.evaluate(() => (document.documentElement.style.fontSize = ''))
}

test('R29 the sign-in, My groups, group and settings screens are easy to use', async ({ browser, people }) => {
  const stranger = await newBrowser(browser)
  await stranger.page.goto('/')
  await expect(stranger.page.getByRole('button', { name: 'Create account' })).toBeVisible()
  await accessible(stranger.page)
  await stranger.context.close()

  const [{ page }] = people
  const group = await send(page, 'post', '/groups', { name: 'A family with a rather long name', type: 'family' })
  await page.goto('/')
  await expect(page.getByTestId('core.group')).toBeVisible()
  await accessible(page)
  await page.getByTestId('core.group').click()
  await expect(page).toHaveURL(new RegExp(`/g/${group.id}$`))
  await expect(page.getByTestId('core.member')).toBeVisible()
  await accessible(page)
  await page.goto('/settings')
  await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible()
  await accessible(page)
})

test('R26 the app installs: manifest and an empty service worker are registered', async ({ people }) => {
  const [{ page }] = people
  await page.goto('/')
  const manifest = await page.locator('link[rel=manifest]').getAttribute('href')
  expect((await page.request.get(manifest!)).ok()).toBeTruthy()
  await expect
    .poll(() => page.evaluate(async () => !!(await navigator.serviceWorker.getRegistration('/'))))
    .toBeTruthy()
})

test('R4 riskiest assumption: a fake-camera capture comes back through SQLite and disk', async ({ newPerson }) => {
  const { page } = await newPerson()
  await page.goto('/')
  const result = await page.evaluate(async () => {
    const media = await navigator.mediaDevices.getUserMedia({ video: true })
    const video = document.createElement('video')
    video.muted = true
    video.srcObject = media
    await video.play()
    const canvas = document.createElement('canvas')
    canvas.width = video.videoWidth
    canvas.height = video.videoHeight
    canvas.getContext('2d')!.drawImage(video, 0, 0)
    media.getTracks().forEach((track) => track.stop())
    const shot = await new Promise<Blob>((done) => canvas.toBlob((b) => done(b!), 'image/jpeg', 0.9))

    const form = new FormData()
    form.append('file', shot, 'shot.jpg')
    const sent = await fetch('/api/test/capture', { method: 'POST', body: form })
    const { id, width, height } = await sent.json()
    const stored = await fetch(`/api/test/capture/${id}`)
    const bitmap = await createImageBitmap(await stored.blob())
    const check = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d')!
    check.drawImage(bitmap, 0, 0)
    const pixels = check.getImageData(0, 0, bitmap.width, bitmap.height).data
    const colours = new Set<number>()
    for (let i = 0; i < pixels.length; i += 4 * 97)
      colours.add((pixels[i] << 16) | (pixels[i + 1] << 8) | pixels[i + 2])
    return {
      status: sent.status,
      type: stored.headers.get('content-type'),
      sent: [canvas.width, canvas.height],
      got: [bitmap.width, bitmap.height],
      said: [width, height],
      colours: colours.size,
    }
  })
  expect(result.status).toBe(200)
  expect(result.type).toBe('image/webp')
  expect(result.sent[0]).toBeGreaterThan(0)
  expect(result.got).toEqual(result.sent)
  expect(result.said).toEqual(result.sent)
  expect(result.colours).toBeGreaterThan(2) // a real picture, not a blank frame
})
