/**
 * T12 in the browser. data-testids:
 *   demo.start   "Try the demo" on every signed-out screen; the language list comes next
 *   demo.label   "Sample data", on every screen of a sandbox
 *   demo.four_pm, demo.next_day, demo.saturday   the controls
 *   demo.nudge   the lock-screen nudge after "4 pm"; a tap opens the camera
 *   guide.start  the question a demo opens with: guide.full, .short, .call, .alone
 *   guide.card   the guide (data-step); guide.show, .next, .skip, .list, .hide, .back
 *   guide.end    the last screen: guide.mine, .rest, .again, .keep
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
  await page.getByTestId('guide.alone').click()
  await expect(page.getByTestId('core.group')).toHaveCount(4)
}

/** As a visitor comes in: the demo, a language, the question. */
async function arrive(page: Page) {
  await page.goto('/')
  await page.getByTestId('demo.start').click()
  await page.getByTestId('setup.lang-en').click({ timeout: 30000 })
  await expect(page.getByTestId('guide.start')).toBeVisible({ timeout: 30000 })
}

/** Follows the guide by its own buttons alone, and gives the steps it went through. */
async function follow(page: Page, until?: string) {
  // Noted in the page: a step can be over before it is looked at from here.
  await page.evaluate(() => {
    const steps: string[] = ((window as any).steps = [])
    const note = () => {
      const step = document.querySelector<HTMLElement>('[data-testid="guide.card"]')?.dataset.step
      if (step && step !== steps.at(-1)) steps.push(step)
    }
    note()
    new MutationObserver(note).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-step'] })
  })
  const card = page.getByTestId('guide.card')
  await expect(async () => {
    if (await page.getByTestId('guide.end').isVisible()) return
    const step = await card.getAttribute('data-step', { timeout: 1000 })
    if (step === until) return
    const next = ['elder.reply', 'elder.send-yes', 'guide.next', 'guide.show'].map((id) => page.getByTestId(id))
    for (const one of next)
      if ((await one.isVisible()) && (await one.isEnabled({ timeout: 500 }))) {
        await one.click({ timeout: 1000 })
        break
      }
    throw new Error(`still going, at ${step}`)
  }).toPass({ intervals: [350], timeout: 150000 })
  return page.evaluate(() => (window as any).steps as string[])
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

test('R30 the guide leads through all ten stops, without a camera or a microphone', async ({ browser }) => {
  test.setTimeout(200000)
  const context = await browser.newContext({ permissions: [] })
  const page = await context.newPage()
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('no', 'NotAllowedError'))
  })
  await arrive(page)
  await page.getByTestId('guide.full').click()
  const steps = await follow(page)
  for (const step of ['plant', 'love', 'sent', 'speak', 'note', 'read', 'source', 'map', 'person', 'fact', 'quote', 'talk', 'guess', 'did', 'grown', 'wrap'])
    expect(steps, step).toContain(step)
  await expect(page.getByTestId('guide.rest')).toHaveCount(0) // everything has been seen
  await page.getByTestId('guide.mine').click()
  await expect(page.getByTestId('demo.start')).toBeVisible()
  expect(await page.evaluate(() => localStorage.getItem('koodu_tour_seen'))).toBeNull()
  await context.close()
})

test('R30 R21 the call alone: Paati answers, her words arrive, and it can be rung again', async ({ browser }) => {
  test.setTimeout(120000)
  const { context, page } = await newBrowser(browser)
  await arrive(page)
  await page.getByTestId('guide.call').click()
  await follow(page, 'speak')
  await expect(page.getByTestId('elder.screen')).toHaveAttribute('lang', 'ta')
  await expect(page.getByTestId('elder.means')).toContainText('Would you like to tell them anything?')
  // Hanging up in the middle leads back to the button that rings her.
  await page.getByTestId('elder.hangup').click()
  await follow(page, 'note')
  await page.getByTestId('guide.next').click()
  await page.getByTestId('guide.again').click()
  await expect(page.getByTestId('elder.play')).toBeVisible()
  await follow(page, 'answer')
  await context.close()
})

test('R30 the guide is still there after a reload, can be put away and can jump', async ({ browser }) => {
  test.setTimeout(120000)
  const { context, page } = await newBrowser(browser)
  await arrive(page)
  await page.getByTestId('guide.short').click()
  await follow(page, 'words')
  await page.reload() // the photo is gone, so it asks for one again
  await expect(page.getByTestId('guide.card')).toHaveAttribute('data-step', 'photo', { timeout: 15000 })
  await page.getByTestId('guide.hide').click()
  await expect(page.getByTestId('guide.card')).toHaveCount(0)
  await page.goto('/profile')
  await page.getByTestId('guide.back').click()
  await page.getByTestId('guide.list').click()
  await page.getByTestId('guide.stop-ask').click()
  await expect(page).toHaveURL(/\/memories/)
  await expect(page.getByTestId('guide.card')).toHaveAttribute('data-step', 'ask')
  await context.close()
})

test('R30 a real account never meets the guide', async ({ people }) => {
  const [{ page }] = people
  await page.goto('/')
  await expect(page.getByTestId('dock.moments')).toBeVisible()
  for (const id of ['guide.start', 'guide.card', 'guide.back']) await expect(page.getByTestId(id)).toHaveCount(0)
})

test('R30 every feature says what Sarvam does there', async ({ browser }) => {
  test.setTimeout(90000)
  const { context, page } = await newBrowser(browser)
  await arrive(page)
  await page.getByTestId('guide.full').click()
  const stops = ['courtyard', 'scene', 'share', 'call', 'echo', 'ask', 'group', 'game', 'quest', 'wrap']
  const words = ['No AI here', 'Dictate', 'Dictate', 'Bulbul', 'Sarvam 105B', 'Gemma 4', 'Saaras', 'Prism', 'Sarvam 105B', 'Bulbul']
  for (const [i, stop] of stops.entries()) {
    await page.getByTestId('guide.list').click()
    await page.getByTestId(`guide.stop-${stop}`).click()
    await page.getByTestId('guide.ai').click()
    await expect(page.getByTestId('guide.ai-list'), stop).toContainText(words[i])
    if (i) await expect(page.getByTestId('guide.ai-list')).toContainText('you see samples')
  }
  // And for someone who looks around alone.
  await page.evaluate(() => localStorage.setItem('koodu_guide', JSON.stringify({ ...JSON.parse(localStorage.koodu_guide), mode: 'off' })))
  await page.goto('/ask')
  await page.getByTestId('demo.ai').click()
  await expect(page.getByTestId('demo.ai-ask')).toContainText('EmbeddingGemma 2')
  await expect(page.getByTestId('demo.ai-call')).not.toHaveAttribute('open', /.*/)
  await context.close()
})
