/**
 * T15: features that were built side by side, working together, and the demo of SPEC from
 * start to end in English and in Kannada. The data-testids are those of the other specs.
 */
import type { Page } from '@playwright/test'
import { newHandle, PIN, send } from './fixtures'
import { at, expect, get, groupOf, hold, openPhoto, pushTarget, rows, sendPhoto, setClock, tap, test } from './helpers'

const KANNADA = /[\u0C80-\u0CFF]/

test('R5 R11 a photo grows the plant, an undone one does not', async ({ people }) => {
  const [asha, ravi] = people
  const group = await groupOf(people)
  await ravi.page.goto(`/g/${group.id}`)
  await ravi.page.getByTestId('plant.tile').click()
  await expect(ravi.page.getByTestId('plant.stage')).toHaveText('Seed')
  await asha.page.goto('/camera')
  await tap(asha.page)
  await asha.page.getByTestId('photos.undo').click()
  await asha.page.waitForTimeout(8000)
  expect((await get(asha.page, `/groups/${group.id}/plant`)).pots[0].g).toBe(0)
  await asha.page.goto('/camera')
  await tap(asha.page)
  await expect(ravi.page.getByTestId('plant.stage')).toHaveText('Sprout', { timeout: 40000 })
})

test('R24 See translation on a caption, a reply, a story and the grandparent’s words', async ({ people }) => {
  const [asha, ravi] = people
  const group = await groupOf(people)
  await send(ravi.page, 'patch', '/me', { lang: 'kn' })
  const mine = await sendPhoto(asha.page, { kind: 'snap', group })
  await openPhoto(ravi.page, mine)
  await send(ravi.page, 'post', `/photos/${mine}/reply`, { text: 'ತುಂಬಾ ಚೆನ್ನಾಗಿದೆ' })
  await sendPhoto(ravi.page, { caption: 'ಬಿಸಿ ದೋಸೆ' })
  await send(ravi.page, 'post', '/stories', { text: 'ಅಜ್ಜಿ ಮನೆ' })
  await send(asha.page, 'post', '/stories', { text: 'Mine' })
  await send(asha.page, 'post', `/groups/${group.id}/elder`, { name: 'Ajji', phone: '+91 55500 00011', lang: 'kn', asked: true })
  const { call_id } = await send(asha.page, 'post', `/groups/${group.id}/elder/play`)
  await send(asha.page, 'post', `/elder-calls/${call_id}/finish`, {
    connected: true, consent_given: true, heard_news: true, message: 'ಊಟ ಮಾಡಿ', message_confirmed: true,
    wants_call: false, stop: false, duration_s: 40, message_lang: 'kn',
  })

  const { page } = asha
  const translate = async (kind: string, original: string) => {
    await expect(page.locator('body')).toContainText(original)
    await page.locator(`[data-testid="see-translation"][data-kind="${kind}"]`).getByRole('button', { name: 'See translation' }).click()
    await expect(page.locator('body')).toContainText(`[en] ${original}`)
  }
  await page.goto('/')
  await page.getByTestId('photos.pile').click()
  await translate('photo', 'ಬಿಸಿ ದೋಸೆ')
  await page.goto('/')
  await page.getByTestId('photos.inbox').click()
  await translate('reply', 'ತುಂಬಾ ಚೆನ್ನಾಗಿದೆ')
  await page.goto('/stories')
  await translate('story', 'ಅಜ್ಜಿ ಮನೆ')
  await page.goto(`/g/${group.id}/snaps`)
  await translate('elder', 'ಊಟ ಮಾಡಿ')
})

test('R2 R16 a story can be spoken', async ({ people }) => {
  const [{ page }] = people
  await groupOf(people)
  await page.goto('/stories')
  await page.getByRole('button', { name: 'Tap to talk' }).first().click()
  await page.waitForTimeout(700)
  await page.getByRole('button', { name: 'Stop' }).click()
  await expect(page.getByTestId('stories.answer')).toHaveValue('This is a sample answer.')
  await page.getByTestId('stories.post').click()
  await expect.poll(async () => (await get(page, '/stories/week')).answered).toBe(true)
})

test('R13 R22 a call and a snap reach the phone, an instant does not', async ({ people }) => {
  const [asha, ravi] = people
  const group = await groupOf(people)
  const phone = await pushTarget()
  await phone.subscribe(ravi.page)
  await sendPhoto(asha.page)
  await setClock(asha.page, at(0, '12:40'))
  await asha.page.waitForTimeout(1000)
  expect(phone.hits).toEqual([])
  await sendPhoto(asha.page, { kind: 'snap', group })
  await setClock(asha.page, at(0, '12:50'))
  await expect.poll(() => phone.hits).toEqual([21600])
  await asha.page.goto(`/g/${group.id}`)
  await asha.page.getByTestId('calls.tile').click()
  await asha.page.getByTestId('calls.start').click()
  await expect.poll(() => phone.hits, { timeout: 5000 }).toEqual([21600, 45]) // at once, not at the next tick
  await asha.page.getByTestId('calls.leave').click()
  await phone.close()
})

test('R14 wrapped sent to the group shows on top of its snaps', async ({ people }) => {
  const [asha, ravi] = people
  const group = await groupOf(people)
  await sendPhoto(asha.page, { kind: 'snap', group, caption: 'Dosa' })
  await setClock(asha.page, at(3, '20:00'))
  await ravi.page.goto(`/g/${group.id}/snaps`)
  await expect(ravi.page.getByRole('heading').first()).toBeVisible()
  await expect(ravi.page.getByTestId('wrapped.pinned')).toHaveCount(0)
  await send(asha.page, 'post', `/groups/${group.id}/wrapped/pin`)
  await ravi.page.reload()
  await ravi.page.getByTestId('wrapped.pinned').click()
  await expect(ravi.page.getByTestId('wrapped.slide')).toBeVisible()
})

test('R27 report from a photo, a reply and a story', async ({ people }) => {
  const [asha, ravi] = people
  const group = await groupOf(people)
  const { page } = asha
  const report = async (kind: string) => {
    await page.getByTestId('account.report').first().click()
    await page.getByTestId('account.reason').fill(`About a ${kind}`)
    await page.getByTestId('account.send-report').click()
    await expect
      .poll(() => rows('SELECT reason FROM report WHERE reporter_id = ? AND kind = ?', asha.id, kind))
      .toEqual([{ reason: `About a ${kind}` }])
  }
  await sendPhoto(ravi.page, { kind: 'snap', group })
  await page.goto(`/g/${group.id}/snaps`)
  await page.getByTestId('photos.snap').click()
  await expect(page.getByTestId('photos.viewer')).toBeVisible()
  await report('photo')

  const mine = await sendPhoto(page, { kind: 'snap', group })
  await openPhoto(ravi.page, mine)
  await send(ravi.page, 'post', `/photos/${mine}/reply`, { text: 'Hm' })
  await page.goto('/')
  await page.getByTestId('photos.inbox').click()
  await expect(page.getByText('Hm', { exact: true })).toBeVisible()
  await report('reply')

  await send(ravi.page, 'post', '/stories', { text: 'Theirs' })
  await send(page, 'post', '/stories', { text: 'Mine' })
  await page.goto('/stories')
  await expect(page.getByTestId('stories.card')).toContainText('Theirs')
  await report('story')
})

test('R4 R1 R2 an invite link in a second browser: language, sign up, setup, then the group', async ({ people, browser }) => {
  const [asha] = people
  const group = await groupOf([asha])
  await asha.page.goto(`/g/${group.id}`)
  await asha.page.getByRole('button', { name: 'Invite' }).click()
  await asha.page.getByRole('button', { name: 'Get a link' }).click()
  const link = await asha.page.getByTestId('core.invite-url').inputValue()
  const context = await browser.newContext()
  const page = await context.newPage()
  await page.goto(link)
  await page.getByTestId('setup.lang-en').click()
  await expect(page.getByText('invited you to Family')).toBeVisible()
  await page.locator('input[name=handle]').fill(newHandle())
  await page.locator('input[name=pin]').fill(PIN)
  await page.locator('input[name=adult]').check()
  await page.locator('form button[type=submit]').click()
  await skipSetup(page)
  await expect(page).toHaveURL(new RegExp(`/g/${group.id}$`))
  await expect(page.getByTestId('core.count')).toHaveText('People: 2')
  await context.close()
})

async function skipSetup(page: Page) {
  await expect(page.getByTestId('setup.question')).toBeVisible()
  for (let step = 0; step < 3; step++) {
    const question = await page.getByTestId('setup.question').innerText()
    await page.getByTestId('setup.skip').click()
    if (step < 2) await expect(page.getByTestId('setup.question')).not.toHaveText(question)
  }
  await expect.poll(async () => (await get(page, '/me')).setup_done).toBe(true)
}

for (const [lang, name] of [['en', 'English'], ['kn', 'Kannada']]) {
  test(`R1 R2 R5 R8 R9 R13 R14 R17 R19 R20 R23 R26 R30 the whole demo in ${name}`, async ({ browser }) => {
    test.setTimeout(420000)
    const context = await browser.newContext() // no keys, no account, nothing chosen
    const page = await context.newPage()
    const id = (testid: string) => page.getByTestId(testid)
    const inLanguage = async () => {
      await expect(page.locator('html')).toHaveAttribute('lang', lang)
      if (lang === 'kn') await expect(page.locator('main')).toContainText(KANNADA)
    }

    await test.step('try the demo, pick a language, answer the puppet', async () => {
      await page.goto('/')
      await expect(id('demo.start')).toBeVisible()
      await id('demo.start').click()
      await expect(id(`setup.lang-${lang}`)).toBeVisible({ timeout: 30000 })
      await id(`setup.lang-${lang}`).click()
      await expect(id('setup.question')).toBeVisible()
      await inLanguage()
      for (const answer of ['Meena', 'Gardening', 'Ajji']) {
        const question = await id('setup.question').innerText()
        await id('setup.answer').fill(answer)
        await id('setup.send').click()
        if (answer !== 'Ajji') await expect(id('setup.question')).not.toHaveText(question)
      }
      await expect.poll(async () => (await get(page, '/me')).setup_done).toBe(true)
      expect((await get(page, '/me')).name).toBe('Meena')
    })

    await page.goto('/')
    const groups = await get(page, '/groups')
    const family = groups.find((g: any) => g.name === 'Family')

    await test.step('my groups, then Family with all its parts', async () => {
      await inLanguage()
      await expect(id('core.group')).toHaveCount(2)
      await expect(id('plant.mini')).toHaveCount(2)
      await expect(id('demo.label')).toBeVisible()
      await id('core.group').filter({ hasText: 'Family' }).click()
      for (const part of ['plant.tile', 'calls.tile', 'tasks.tile', 'photos.tile', 'elder.card', 'wrapped.tile'])
        await expect(id(part)).toBeVisible()
      await inLanguage()
    })

    await test.step('call the group: sample people join and the plant grows', async () => {
      await id('calls.tile').click()
      await id('calls.start').click()
      await expect(id('calls.fake-label')).toBeVisible()
      await expect.poll(() => id('calls.person').count(), { timeout: 60000 }).toBeGreaterThan(1)
      await page.waitForTimeout(40000)
      await id('calls.leave').click()
      await expect
        .poll(async () => (await get(page, `/groups/${family.id}`)).stage, { timeout: 30000 })
        .toBe(family.stage + 1)
      await page.goto(`/g/${family.id}`)
      await expect(id('calls.tile')).toBeVisible()
      await expect(page.locator('body')).not.toContainText(/missed|call history/i)
    })

    await test.step('finish a task', async () => {
      await id('tasks.tile').click()
      await id('tasks.item').first().getByTestId('tasks.done').click()
      await expect(id('tasks.item').first()).toHaveAttribute('data-done', 'true')
    })

    await test.step('camera: tap for everyone, hold for the open group', async () => {
      await page.goto(`/g/${family.id}`)
      await id('photos.shoot').click()
      await tap(page)
      await expect(id('photos.undo')).toBeVisible()
      await page.waitForTimeout(6000)
      await page.goto(`/g/${family.id}`)
      await id('photos.shoot').click()
      await hold(page)
      await expect(id('photos.undo')).toBeVisible()
      await page.waitForTimeout(6000)
      await page.goto(`/g/${family.id}/snaps`)
      await id('photos.sent').first().click()
      await expect(id('photos.viewer')).toHaveCount(0)
    })

    await test.step('the pile: laugh, heart, reply, gone', async () => {
      await page.goto('/')
      await expect(id('photos.pile')).toBeVisible({ timeout: 60000 })
      const [first] = await get(page, '/photos/pile')
      await id('photos.pile').click()
      await expect(id('photos.viewer').locator('img')).toBeVisible()
      await id('photos.laugh').click()
      await id('photos.heart').click()
      await id('photos.reply').fill('So nice')
      await id('photos.send-reply').click()
      await id('photos.next').click()
      await expect.poll(async () => (await page.request.get(`/api/photos/${first.id}/image`)).ok()).toBe(false)
      expect((await get(page, '/photos/pile')).map((p: any) => p.id)).not.toContain(first.id)
    })

    await test.step('4 pm: nudge, camera, photos landing silently', async () => {
      await page.goto('/')
      const before = (await get(page, '/sync')).pile
      await id('demo.four_pm').click()
      await id('demo.nudge').click()
      await expect(id('photos.camera')).toBeVisible()
      await tap(page)
      await expect(id('photos.undo')).toBeVisible()
      await expect.poll(async () => (await get(page, '/sync')).pile, { timeout: 60000 }).toBeGreaterThan(before)
    })

    await test.step('the grandparent’s call in Kannada, with a reply', async () => {
      await page.goto(`/g/${family.id}`)
      await id('elder.play').click()
      await id('elder.answer').click()
      await expect(id('elder.simulated')).toBeVisible()
      await expect(id('elder.screen')).toContainText(KANNADA)
      await expect(id('elder.consent-yes').or(id('elder.reply')).first()).toBeVisible()
      if (await id('elder.consent-yes').isVisible()) await id('elder.consent-yes').click()
      await id('elder.reply').click()
      await id('elder.send-yes').click()
      await expect.poll(() => rows('SELECT id FROM elder_note WHERE group_id = ? AND via_user IS NOT NULL', family.id).length).toBeGreaterThan(0)
      await id('elder.back').click()
      await page.goto(`/g/${family.id}/snaps`)
      await expect(id('photos.elder-note').first()).toBeVisible()
    })

    await test.step('Saturday: wrapped plays', async () => {
      await page.goto('/')
      await id('demo.saturday').click()
      await expect
        .poll(async () => (await page.request.get(`/api/groups/${family.id}/wrapped`)).status(), { timeout: 30000 })
        .toBe(200)
      await page.goto(`/g/${family.id}`)
      await id('wrapped.tile').click()
      await expect(id('wrapped.slide')).toHaveAttribute('data-type', 'intro')
      for (let n = 0; n < 30 && (await id('wrapped.slide').getAttribute('data-type')) !== 'summary'; n++) {
        await id('wrapped.next').click()
        await page.waitForTimeout(150)
      }
      await expect(id('wrapped.slide')).toHaveAttribute('data-type', 'summary')
    })

    await test.step('stories: answer, unlock, move someone', async () => {
      await page.goto('/stories')
      const week = await get(page, '/stories/week')
      if (!week.answered) {
        await id('stories.answer').fill('At my grandmother’s house')
        await id('stories.post').click()
      }
      await expect.poll(async () => (await get(page, '/stories/week')).answered).toBe(true)
      expect((await get(page, '/stories/week')).received.every((card: any) => !card.locked)).toBe(true)
      await id('stories.circles').click()
      await id('stories.circle-row').first().getByRole('combobox').selectOption('close')
      await expect
        .poll(async () => (await get(page, '/stories/circles')).filter((p: any) => p.level === 'close').length)
        .toBeGreaterThan(0)
      await inLanguage()
      await expect(id('demo.label')).toBeVisible()
    })
    await context.close()
  })
}

test('R29 every main action is at most two taps from My groups', async ({ people }) => {
  const [{ page }] = people
  await groupOf(people)
  const parts = [
    ['plant.tile', 'plant.view'], ['calls.tile', 'calls.start'], ['tasks.tile', 'tasks.item'],
    ['photos.shoot', 'photos.shutter'], ['elder.add', 'elder.name'],
  ]
  for (const [tile, opens] of parts) {
    await page.goto('/')
    await page.getByTestId('core.group').click()
    await page.getByTestId(tile).click()
    await expect(page.getByTestId(opens).first(), tile).toBeVisible()
  }
})
