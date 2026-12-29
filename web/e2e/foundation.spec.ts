import type { Page } from '@playwright/test'
import { expect, newBrowser, newHandle, PIN, send, test } from './fixtures'
import { accessible } from './helpers'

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
  await amma.page.getByTestId('welcome.start').click()
  await signUpByForm(amma.page)
  // Once the setup feature exists a new account is asked to set up first.
  await send(amma.page, 'patch', '/me', { setup_done: true })
  await amma.page.goto('/')
  await amma.page.getByTestId('home.create').click()
  await amma.page.getByTestId('new.family').click()
  await amma.page.getByTestId('new.name').fill('Family')
  await amma.page.getByRole('button', { name: 'Continue' }).click()
  await amma.page.getByTestId('new.make').click()
  await amma.page.getByTestId('plant.later').click()
  await expect(amma.page.getByTestId('core.invite-url')).toBeVisible()
  const link = await amma.page.getByTestId('core.invite-url').inputValue()
  expect(link).toMatch(/\/join\/[\w-]+$/)
  await amma.page.getByTestId('invite.done').click()
  await expect(amma.page.getByRole('heading', { name: 'Family' })).toBeVisible()
  await amma.page.getByTestId('courtyard.settings').click()
  await expect(amma.page.getByTestId('core.count')).toHaveText('People: 1')

  await appa.page.goto(link)
  await expect(appa.page.getByText('invited you to Family')).toBeVisible()
  await appa.page.getByRole('button', { name: 'Join Family' }).click()
  await signUpByForm(appa.page)
  await send(appa.page, 'patch', '/me', { setup_done: true })
  if (!/\/g\//.test(appa.page.url())) await appa.page.goto(link)
  await expect(appa.page).toHaveURL(/\/g\/\w+$/)
  await appa.page.getByTestId('courtyard.settings').click()
  await expect(appa.page.getByTestId('core.count')).toHaveText('People: 2')

  // No reload, and sooner than the 15 s poll: this came through the stream.
  await expect(amma.page.getByTestId('core.count')).toHaveText('People: 2', { timeout: 8000 })
  await expect(amma.page.getByTestId('core.member')).toHaveCount(2)
  await amma.page.getByRole('button', { name: 'Back' }).click()
  await amma.page.getByTestId('dock.home').click()
  await expect(amma.page.getByTestId('core.group')).toContainText('2 people')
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
  await asha.page.getByTestId('home.join').click()
  await asha.page.getByLabel('Paste the link').fill('https://example.com/elsewhere')
  await asha.page.getByRole('button', { name: 'Join a courtyard' }).last().click()
  await expect(asha.page.getByRole('alert')).toHaveText('No group found for that link')
  await asha.page.goto('/join/not-a-real-link')
  await expect(asha.page.getByRole('alert')).toHaveText('No group found for that link')
})

test('the first visit to a courtyard has three short cards, once', async ({ browser }) => {
  const { context, page } = await newBrowser(browser)
  await send(page, 'post', '/auth/signup', { handle: newHandle(), pin: PIN, adult: true })
  await send(page, 'patch', '/me', { setup_done: true, name: 'Asha' })
  const { id } = await send(page, 'post', '/groups', { name: 'Family', type: 'family' })
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('first')) localStorage.removeItem('koodu_tour_seen')
    sessionStorage.setItem('first', '1')
  })
  await page.goto(`/g/${id}`)
  const tour = page.getByTestId('courtyard.tour')
  await expect(tour).toBeVisible()
  await tour.getByRole('button', { name: 'Next' }).click()
  await tour.getByRole('button', { name: 'Next' }).click()
  await page.getByTestId('courtyard.tour_skip').click()
  await expect(tour).toHaveCount(0)
  await page.reload()
  await expect(page.getByTestId('courtyard.recent')).toBeVisible()
  await expect(tour).toHaveCount(0)
  await context.close()
})

test('R3 sign out, sign in again, and a wrong PIN is refused', async ({ people }) => {
  const [{ page, handle }] = people
  await page.goto('/settings')
  await page.getByRole('button', { name: 'Sign out' }).click()
  await page.getByTestId('setup.lang-en').click() // the next person may read another language
  await page.getByTestId('welcome.signin').click()
  await page.getByLabel('Handle').fill(handle)
  await page.getByLabel('6-digit PIN').fill('000000')
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page.getByRole('alert')).toHaveText('Wrong handle or PIN.')
  await page.getByLabel('6-digit PIN').fill(PIN)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page.getByTestId('home.create')).toBeVisible()
  expect((await page.request.get('/api/me')).status()).toBe(200)
})

test('R29 the sign-in, My groups, group and settings screens are easy to use', async ({ browser, people }) => {
  const stranger = await newBrowser(browser)
  await stranger.page.goto('/')
  await expect(stranger.page.getByTestId('welcome.start')).toBeVisible()
  await accessible(stranger.page, 'welcome')
  await stranger.page.getByTestId('welcome.start').click()
  await expect(stranger.page.getByRole('button', { name: 'Create account' })).toBeVisible()
  await accessible(stranger.page, 'the account form')
  await stranger.context.close()

  const [{ page }] = people
  const group = await send(page, 'post', '/groups', { name: 'A family with a rather long name', type: 'family' })
  await page.goto('/')
  await expect(page.getByTestId('core.group')).toBeVisible()
  await accessible(page, 'home')
  await page.getByTestId('core.group').click()
  await expect(page).toHaveURL(new RegExp(`/g/${group.id}$`))
  await expect(page.getByTestId('courtyard.recent')).toBeVisible()
  await accessible(page, 'a courtyard')
  await page.getByTestId('courtyard.settings').click()
  await expect(page.getByTestId('core.member')).toBeVisible()
  await accessible(page, 'its people')
  await page.goto('/settings')
  await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible()
  await accessible(page, 'settings')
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
