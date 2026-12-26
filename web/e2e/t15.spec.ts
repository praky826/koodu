/**
 * T15: R29 on every screen of a sandbox, in English and Kannada. Targets, text size, contrast
 * and labels (helpers' `accessible`), and at 200% text: nothing sideways, the floating buttons
 * apart and never over something that cannot be scrolled clear, "Sample data" over no words.
 */
import type { Page } from '@playwright/test'
import { newBrowser, send } from './fixtures'
import { accessible, expect, get, test } from './helpers'

async function enter(page: Page, lang: string) {
  await page.goto('/')
  await page.getByTestId('demo.start').click()
  await page.getByTestId(`setup.lang-${lang}`).click()
  await expect.poll(async () => (await page.request.get('/api/me')).status(), { timeout: 30000 }).toBe(200)
  await send(page, 'patch', '/me', { setup_done: true, name: 'Meena', lang })
  await page.goto('/')
  await expect(page.getByTestId('core.group')).toHaveCount(3)
}

/** What is wrong with the layout as it stands. */
const layout = (page: Page) =>
  page.evaluate(() => {
    const out: string[] = []
    const boxes = (selector: string) => [...document.querySelectorAll(selector)].filter((e) => e.checkVisibility()).map((e) => ({ e, b: e.getBoundingClientRect() }))
    const meet = (a: DOMRect, b: DOMRect) => a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1
    for (const layer of [document.documentElement, ...document.querySelectorAll('dialog[open], .wrapped, .elder-full, .calls-full')])
      if (layer.scrollWidth > layer.clientWidth + 1) out.push(`sideways ${layer.className}`)
    const buttons = boxes('.photos-fab')
    buttons.forEach((a, i) => buttons.slice(i + 1).forEach((b) => meet(a.b, b.b) && out.push('buttons overlap')))
    const [label] = boxes('.demo-label')
    if (!label) return [...out, 'no label']
    for (const { e, b } of boxes('.calls-full, .elder-full, .wrapped, .photos-viewer[open]'))
      if (b.top < label.b.bottom - 1) out.push(`under the label ${e.className}`)
    scrollTo(0, 0)
    for (const { e, b } of boxes('main h1'))
      if (meet(b, label.b)) out.push(`label over ${e.textContent}`)
    scrollTo(0, document.documentElement.scrollHeight)
    if (!document.querySelector('dialog[open], .wrapped'))
      for (const { e, b } of boxes('main :is(button, a, p, h2, input, select, label)'))
        if (boxes('.photos-fab').some((f) => meet(b, f.b))) out.push(`covered at the end: ${e.textContent?.slice(0, 40)}`)
    scrollTo(0, 0)
    return out
  })

async function check(page: Page, screen: string) {
  await test.step(screen, async () => {
    await expect(page.getByTestId('demo.label'), screen).toBeVisible()
    await accessible(page)
    await page.evaluate(() => (document.documentElement.style.fontSize = '200%'))
    expect(await layout(page), screen).toEqual([])
    await page.evaluate(() => (document.documentElement.style.fontSize = ''))
  })
}

for (const lang of ['en', 'kn'])
  test(`R29 every screen of a sandbox (${lang})`, async ({ browser }) => {
    test.setTimeout(240000)
    const { context, page } = await newBrowser(browser)
    const id = (name: string) => page.getByTestId(name)
    await enter(page, lang)
    await check(page, 'home')
    const groups = await get(page, '/groups')
    const group = groups.find((g: { name: string }) => g.name === 'Family')
    const home = `/g/${group.id}`
    await page.goto(home)
    await expect(id('elder.card')).toBeVisible()
    await check(page, 'group')
    for (const [tile, ready] of [['plant.tile', 'plant.stage'], ['tasks.tile', 'tasks.item'], ['calls.tile', 'calls.start']]) {
      await page.goto(home)
      await id(tile).click()
      await expect(id(ready).first()).toBeVisible()
      await check(page, tile)
    }
    await id('calls.start').click()
    await expect(id('calls.fake-label')).toBeVisible()
    await check(page, 'call')
    await id('calls.leave').click()
    for (const path of [`${home}/snaps`, '/camera', '/stories', '/settings', '/privacy']) {
      await page.goto(path)
      await expect(page.locator('main h1')).toBeVisible()
      await page.waitForTimeout(800) // the event stream never goes idle
      await check(page, path)
    }
    await page.goto(home)
    await id('account.person').first().click()
    await check(page, 'member menu')
    await page.goto(home)
    await id('elder.play').click()
    await check(page, 'handset ringing')
    await id('elder.answer').click()
    await check(page, 'handset news')
    await page.goto('/')
    await id('photos.pile').click()
    await expect(id('photos.viewer').locator('img')).toBeVisible()
    await check(page, 'open photo')
    await id('photos.next').click()
    await page.goto('/')
    await id('demo.saturday').click()
    await expect.poll(async () => (await get(page, '/groups')).find((g: { name: string }) => g.name === 'Family').wrapped_ready, { timeout: 30000 }).toBe(true)
    await page.goto(`${home}/wrapped`)
    for (let n = 0; n < 20; n++) {
      await expect(id('wrapped.slide')).toBeVisible()
      const type = await id('wrapped.slide').getAttribute('data-type')
      await check(page, `wrapped ${n} ${type}`)
      if (type === 'summary') break
      await id('wrapped.next').click()
    }
    await context.close()
  })
