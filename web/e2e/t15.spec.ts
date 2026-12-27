/**
 * T15: R29 on every screen of a sandbox, in English and Kannada. Targets, text size, contrast
 * and labels (helpers' `accessible`), and at 200% text: nothing sideways, the floating buttons
 * apart and never over something that cannot be scrolled clear, "Sample data" over no words,
 * and no word of a wrapped button, name or title broken across two lines.
 * Also R4: the "yes" given by signing up from an invite link outlives a lost answer.
 */
import type { Page } from '@playwright/test'
import { newBrowser, newHandle, PIN, send } from './fixtures'
import { accessible, expect, get, groupOf, test } from './helpers'

async function enter(page: Page, lang: string) {
  await page.goto('/')
  await page.getByTestId('demo.start').click()
  await page.getByTestId(`setup.lang-${lang}`).click()
  await expect.poll(async () => (await page.request.get('/api/me')).status(), { timeout: 30000 }).toBe(200)
  await send(page, 'patch', '/me', { setup_done: true, name: 'Meena', lang })
  await page.goto('/')
  await expect(page.getByTestId('core.group')).toHaveCount(2)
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
    for (const { e } of boxes('.wrapped :is(button, h1, h2, b, .wrapped-huge, .wrapped-rows span)')) {
      const walk = document.createTreeWalker(e, NodeFilter.SHOW_TEXT)
      for (let node = walk.nextNode(); node; node = walk.nextNode())
        for (const word of node.textContent!.matchAll(/\S+/g)) {
          const range = document.createRange()
          range.setStart(node, word.index)
          range.setEnd(node, word.index + word[0].length)
          const lines = [...range.getClientRects()].filter((r) => r.width > 1)
          if (lines.some((r) => r.top > lines[0].top + lines[0].height / 2)) out.push(`word split: ${word[0]}`)
        }
    }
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

for (const [how, lose] of [['the page is reloaded', 'hang'], ['the connection drops', 'drop']] as const)
  test(`R4 someone invited still joins when ${how} mid-way`, async ({ browser, people }) => {
    const [asha] = people
    const group = await groupOf([asha])
    const { url } = await send(asha.page, 'post', `/groups/${group.id}/invites`)
    const { context, page } = await newBrowser(browser)
    // Every try to accept is lost until the network is "back".
    let lost = true
    let tries = 0
    await page.route('**/api/invites/*/accept', (route) => {
      tries++
      if (!lost) return route.continue()
      if (lose === 'drop') return route.abort('failed')
    })
    await page.goto(url)
    await page.locator('input[name=handle]').fill(newHandle())
    await page.locator('input[name=pin]').fill(PIN)
    await page.locator('input[name=adult]').check()
    await page.locator('form button[type=submit]').click()
    await expect(page).toHaveURL(/\/setup$/)
    const before = tries
    for (let step = 0; step < 3; step++) {
      const question = await page.getByTestId('setup.question').innerText()
      await page.getByTestId('setup.skip').click()
      if (step < 2) await expect(page.getByTestId('setup.question')).not.toHaveText(question)
    }
    await expect.poll(() => tries).toBeGreaterThan(before) // the join after setup, lost too
    if (lose === 'drop') await expect(page.getByRole('alert')).toBeVisible()
    lost = false
    await page.reload()
    await expect(page).toHaveURL(new RegExp(`/g/${group.id}$`))
    await expect(page.getByTestId('core.count')).toHaveText('People: 2')
    expect(await page.evaluate(() => sessionStorage.getItem('koodu_join'))).toBeNull()
    await context.close()
  })

test('R4 the join answered while the puppet is up still leads to the group', async ({ browser, people }) => {
  const [asha] = people
  const group = await groupOf([asha])
  const { url } = await send(asha.page, 'post', `/groups/${group.id}/invites`)
  const { context, page } = await newBrowser(browser)
  let answer = () => {}
  const puppetUp = new Promise<void>((go) => (answer = go))
  await page.route('**/api/invites/*/accept', async (route) => {
    await puppetUp
    await route.continue()
  })
  await page.goto(url)
  await page.locator('input[name=handle]').fill(newHandle())
  await page.locator('input[name=pin]').fill(PIN)
  await page.locator('input[name=adult]').check()
  await page.locator('form button[type=submit]').click()
  await expect(page.getByTestId('setup.question')).toBeVisible()
  // Watch for the yes being dropped: a reload just then would leave them on the invite.
  await page.evaluate(() => {
    const remove = sessionStorage.removeItem.bind(sessionStorage)
    Storage.prototype.removeItem = (key: string) => {
      if (key === 'koodu_join') document.documentElement.dataset.dropped = 'yes'
      remove(key)
    }
  })
  const joined = page.waitForResponse('**/api/invites/*/accept')
  answer()
  await (await joined).finished()
  await page.waitForTimeout(500) // the app has handled the answer by now
  await expect(page.locator('html')).not.toHaveAttribute('data-dropped')
  await send(page, 'patch', '/me', { setup_done: true }) // finished somewhere else
  await page.goto(url)
  await expect(page).toHaveURL(new RegExp(`/g/${group.id}$`))
  await context.close()
})
