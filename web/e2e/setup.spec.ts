/**
 * T6 in the browser. data-testids:
 *   setup.lang-<code>   one per language on /language, in its own script
 *   setup.question      what the puppet says;  setup.answer  the text box;
 *   setup.send, setup.skip  buttons;  setup.simulated  the label while speech is faked
 *   setup.language      in Settings, opens the same list
 *   setup.listen-in     "Listen in…" for set B languages
 *   see-translation     (CONTRACTS 1) a button in it shows the translated text
 */
import type { Page } from '@playwright/test'
import { readdirSync, readFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { newHandle, origin, PIN, send } from './fixtures'
import { accessible, expect, get, groupOf, noOverflow, rows, sendPhoto, test } from './helpers'

const SRC = join(import.meta.dirname, '../src')
const json = (path: string) => JSON.parse(readFileSync(join(SRC, path), 'utf8')) as Record<string, string>

async function account(page: Page) {
  await page.locator('input[name=handle]').fill(newHandle())
  await page.locator('input[name=pin]').fill(PIN)
  await page.locator('input[name=adult]').check()
  await page.locator('form button[type=submit]').click()
}

test('R1 R2 a newcomer picks a language, signs up and meets the puppet, by voice and by typing', async ({ browser }) => {
  const context = await browser.newContext() // nothing chosen yet
  const page = await context.newPage()
  await page.goto('/')
  await expect(page).toHaveURL(/\/language$/)
  await expect(page.locator('[data-testid^="setup.lang-"]')).toHaveCount(23)
  await expect(page.getByTestId('setup.lang-kn')).toContainText('ಕನ್ನಡ')
  await expect(page.getByTestId('setup.lang-ur')).toContainText('اردو')
  await accessible(page)
  await page.getByTestId('setup.lang-en').click()
  await account(page)

  await expect(page).toHaveURL(/\/setup$/)
  const question = page.getByTestId('setup.question')
  await expect(question).toContainText('name')
  await accessible(page)
  const first = await question.innerText()

  // By voice: the text lands in the box, to be checked before it is sent.
  await page.getByRole('button', { name: 'Tap to talk' }).click()
  await page.waitForTimeout(700)
  await page.getByRole('button', { name: 'Stop' }).click()
  await expect(page.getByTestId('setup.answer')).toHaveValue('This is a sample answer.')
  await expect(page.getByTestId('setup.simulated')).toBeVisible()
  await page.getByTestId('setup.answer').fill('Meena')
  await page.getByTestId('setup.send').click()
  await expect(question).not.toHaveText(first)
  const second = await question.innerText()
  await page.getByTestId('setup.answer').fill('Gardening')
  await page.getByTestId('setup.send').click()
  await expect(question).not.toHaveText(second)
  await page.getByTestId('setup.answer').fill('Ajji')
  const saved = page.waitForResponse((r) => r.url().endsWith('/api/me') && r.request().method() === 'PATCH')
  await page.getByTestId('setup.send').click()
  await saved
  await expect.poll(async () => (await get(page, '/me')).setup_done, { timeout: 15000 }).toBe(true)
  const me = await get(page, '/me')
  expect([me.name, me.hobby, me.lang]).toEqual(['Meena', 'Gardening', 'en'])
  expect(JSON.stringify(me)).not.toContain('Ajji')
  expect(rows('SELECT talk_to FROM app_user WHERE id = ?', me.id)).toEqual([{ talk_to: 'Ajji' }])
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'My groups' })).toBeVisible() // and never again
  await context.close()
})

test('R2 every question can be skipped', async ({ newPerson }) => {
  const { page, id } = await newPerson()
  await send(page, 'patch', '/me', { setup_done: false, name: '' })
  await page.goto('/')
  await expect(page).toHaveURL(/\/setup$/)
  for (let step = 0; step < 3; step++) {
    const question = await page.getByTestId('setup.question').innerText()
    await page.getByTestId('setup.skip').click()
    if (step < 2) await expect(page.getByTestId('setup.question')).not.toHaveText(question)
  }
  await expect.poll(async () => (await get(page, '/me')).setup_done).toBe(true)
  expect(rows('SELECT hobby, talk_to FROM app_user WHERE id = ?', id)).toEqual([{ hobby: '', talk_to: '' }])
})

test('R2 when speech fails you type instead', async ({ newPerson }) => {
  const { page } = await newPerson()
  await send(page, 'patch', '/me', { setup_done: false })
  await page.route('**/api/setup/transcribe', (route) =>
    route.fulfill({ status: 503, json: { error: { code: 'unavailable', message_key: 'errors.unavailable' } } }))
  await page.goto('/setup')
  await page.getByRole('button', { name: 'Tap to talk' }).click()
  await page.waitForTimeout(500)
  await page.getByRole('button', { name: 'Stop' }).click()
  await expect(page.getByText('Type it instead')).toBeVisible()
  await expect(page.getByTestId('setup.answer')).toBeFocused()
})

test('R1 changing the language in Settings changes every visible string', async ({ people }) => {
  const [{ page }] = people
  const group = await groupOf(people, 'ಮನೆ')
  await page.goto('/settings')
  await page.getByTestId('setup.language').click()
  await page.getByTestId('setup.lang-kn').click()
  await expect.poll(async () => (await get(page, '/me')).lang).toBe('kn')

  // English of the screens merged by phase 3, except what is the same in Kannada.
  const kannada = json('i18n/kn.json')
  const english = new Set<string>()
  for (const path of ['i18n/strings.en.json', ...['photos', 'plant', 'tasks'].map((f) => `features/${f}/strings.en.json`)])
    if (existsSync(join(SRC, path)))
      for (const [key, text] of Object.entries(json(path))) if (kannada[key] && kannada[key] !== text) english.add(text)
  // A word that a later feature also uses may still be English there.
  for (const feature of readdirSync(join(SRC, 'features')))
    if (!['photos', 'plant', 'tasks'].includes(feature) && existsSync(join(SRC, 'features', feature, 'strings.en.json')))
      for (const text of Object.values(json(`features/${feature}/strings.en.json`))) english.delete(text)

  for (const path of ['/', `/g/${group.id}`, `/g/${group.id}/snaps`, '/camera', '/settings']) {
    await page.goto(path)
    await expect(page.locator('html')).toHaveAttribute('lang', 'kn')
    await expect(page.locator('main')).toContainText(/[\u0C80-\u0CFF]/)
    const shown = await page.evaluate(() => {
      const out: string[] = []
      for (const el of document.querySelectorAll('body *')) {
        if (!el.checkVisibility()) continue
        for (const node of el.childNodes) if (node.nodeType === 3 && node.textContent!.trim()) out.push(node.textContent!.trim())
        for (const name of ['aria-label', 'placeholder', 'alt']) if (el.getAttribute(name)) out.push(el.getAttribute(name)!)
      }
      return out
    })
    expect(shown.filter((text) => english.has(text)), path).toEqual([])
  }
  // The language stays after a reload and follows the account.
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('lang', 'kn')
})

test('R1 a language without a catalogue says so and shows English', async ({ people }) => {
  const [{ page }] = people
  await page.goto('/settings')
  await page.getByTestId('setup.language').click()
  await page.getByTestId('setup.lang-sat').click()
  await expect.poll(async () => (await get(page, '/me')).lang).toBe('sat')
  if (!existsSync(join(SRC, 'i18n/sat.json')))
    await expect(page.getByText('Koodu is still learning this language. Showing English.')).toBeVisible()
  await page.goto('/')
  await expect(page.locator('main')).not.toBeEmpty()
  await expect(page.locator('main')).not.toContainText(/core\.|setup\.|undefined/)
})

test('R1 R2 Urdu has no voice and offers one it can listen in', async ({ newPerson }) => {
  const { page } = await newPerson()
  await send(page, 'patch', '/me', { lang: 'ur', voice_lang: 'ur', setup_done: false })
  await page.goto('/setup')
  await expect(page.getByTestId('setup.question')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Hear it' })).toHaveCount(0)
  await expect(page.getByTestId('setup.listen-in')).toBeVisible()
  // Right to left only when the words themselves are.
  const dir = existsSync(join(SRC, 'i18n/ur.json')) ? 'rtl' : 'ltr'
  await expect(page.locator('html')).toHaveAttribute('dir', dir)
  await noOverflow(page)
})

test('R1 the layout also works from right to left', async ({ people }) => {
  const [{ page }] = people
  const group = await groupOf(people)
  await page.goto('/')
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  await page.goto('/language')
  await expect(page.getByTestId('setup.lang-ur')).toBeVisible()
  for (const path of ['/', `/g/${group.id}`, '/settings', '/language']) {
    await page.goto(path)
    await expect(page.locator('main').getByRole('button').first()).toBeVisible()
    await page.evaluate(() => (document.documentElement.dir = 'rtl'))
    await noOverflow(page)
  }
})

test('R1 a script loads its font only when it is needed', async ({ people }) => {
  const [{ page }] = people
  const fonts: string[] = []
  page.on('request', (r) => r.resourceType() === 'font' && fonts.push(r.url()))
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'My groups' })).toBeVisible()
  await page.waitForLoadState('networkidle').catch(() => {})
  expect(fonts.filter((url) => /kannada/i.test(url))).toEqual([])
  await page.goto('/settings')
  await page.getByTestId('setup.language').click()
  await page.getByTestId('setup.lang-kn').click()
  await expect.poll(() => fonts.filter((url) => /kannada/i.test(url)).length).toBeGreaterThan(0)
})

test('R24 See translation under a caption', async ({ people }) => {
  const [asha, ravi] = people
  await groupOf(people)
  await send(asha.page, 'patch', '/me', { lang: 'kn' })
  await sendPhoto(asha.page, { caption: 'ಬಿಸಿ ದೋಸೆ' })
  await send(asha.page, 'patch', '/me', { lang: 'en' })
  await sendPhoto(asha.page, { caption: 'Plain English' })
  await ravi.page.goto('/')
  await ravi.page.getByTestId('photos.pile').click()
  const see = ravi.page.getByTestId('see-translation')
  await expect(see).toHaveAttribute('data-kind', 'photo')
  await see.getByRole('button', { name: 'See translation' }).click()
  await expect(ravi.page.getByTestId('photos.viewer')).toContainText('[en] ಬಿಸಿ ದೋಸೆ')
  await ravi.page.getByTestId('photos.next').click()
  await expect(ravi.page.getByTestId('photos.viewer')).toContainText('Plain English')
  await expect(ravi.page.getByRole('button', { name: 'See translation' })).toHaveCount(0)
})

test('R24 a failed translation leaves the text and can be tapped again', async ({ people }) => {
  const [asha, ravi] = people
  await groupOf(people)
  await send(asha.page, 'patch', '/me', { lang: 'kn' })
  await sendPhoto(asha.page, { caption: 'ಬಿಸಿ ದೋಸೆ' })
  await ravi.page.route('**/api/translate', (route) =>
    route.fulfill({ status: 503, json: { error: { code: 'unavailable', message_key: 'errors.unavailable' } } }))
  await ravi.page.goto('/')
  await ravi.page.getByTestId('photos.pile').click()
  await ravi.page.getByRole('button', { name: 'See translation' }).click()
  await expect(ravi.page.getByTestId('photos.viewer')).toContainText('ಬಿಸಿ ದೋಸೆ')
  await ravi.page.unroute('**/api/translate')
  await ravi.page.getByRole('button', { name: 'See translation' }).click()
  await expect(ravi.page.getByTestId('photos.viewer')).toContainText('[en] ಬಿಸಿ ದೋಸೆ')
})

test('R1 signed out, the language can be chosen too', async ({ browser }) => {
  const context = await browser.newContext()
  const page = await context.newPage()
  await page.goto(`${origin}/language`)
  await page.getByTestId('setup.lang-kn').click()
  await expect(page.locator('html')).toHaveAttribute('lang', 'kn')
  await expect(page.locator('main')).toContainText(/[\u0C80-\u0CFF]/)
  await context.close()
})
