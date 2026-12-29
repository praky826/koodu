/**
 * T11 in the browser, on the fake handset. data-testids:
 *   elder.tile         on /g/:id/people; opens /g/:id/ajji, with elder.card or, before
 *                      there is a grandparent, the form: elder.name, elder.phone, elder.lang,
 *                      elder.asked (a checkbox) and elder.save
 *   elder.play         "Play the call" starts it: a phone rings with elder.answer
 *   elder.screen       what the voice says;  elder.simulated  the label
 *   elder.consent-yes, elder.consent-no   the first call only
 *   elder.reply        a sample spoken message, read back, then elder.send-yes
 *   elder.call-me      "Ask them to call me";  elder.hangup;  elder.back  to the app
 *   elder.nothing-new  "No new news, so no call"
 */
import { send } from './fixtures'
import { expect, get, groupOf, readable, rows, sendPhoto, sized, test } from './helpers'

test('R18 adding a grandparent needs a tick and offers the twelve call languages', async ({ people }) => {
  const [asha, ravi] = people
  const group = await groupOf(people)
  const { page } = asha
  await page.goto(`/g/${group.id}/people`)
  await page.getByTestId('elder.tile').click()
  await expect(page.getByTestId('elder.lang').locator('option[value]:not([value=""])')).toHaveCount(12)
  await readable(page)
  await page.getByTestId('elder.name').fill('Ajji')
  await page.getByTestId('elder.phone').fill('+91 55500 00001')
  await page.getByTestId('elder.lang').selectOption('kn')
  await page.getByTestId('elder.save').click()
  expect(rows('SELECT id FROM elder WHERE group_id = ?', group.id)).toEqual([]) // not without the tick
  await page.getByTestId('elder.asked').check()
  await page.getByTestId('elder.save').click()
  await expect(page.getByTestId('elder.card')).toContainText('Ajji')
  await ravi.page.goto(`/g/${group.id}/people`)
  await ravi.page.getByTestId('elder.tile').click()
  await expect(ravi.page.getByTestId('elder.card')).toContainText('Ajji')
  await expect(ravi.page.locator('body')).not.toContainText(/0001/)
})

test('R19 R20 R21 R26 play the call: yes, the news, a reply; then nothing new', async ({ people }) => {
  const [asha, ravi] = people
  const group = await groupOf(people)
  await send(asha.page, 'post', `/groups/${group.id}/elder`, { name: 'Ajji', phone: '+91 55500 00003', lang: 'kn', asked: true })
  await sendPhoto(ravi.page, { kind: 'snap', group, caption: 'Hot dosa' })
  const { page } = asha
  await page.goto(`/g/${group.id}/ajji`)
  await page.getByTestId('elder.play').click()
  await expect(page.getByTestId('elder.answer')).toBeVisible()
  await expect(page.getByTestId('elder.simulated')).toBeVisible()
  await readable(page)
  await page.getByTestId('elder.answer').click()
  await expect(page.getByTestId('elder.screen')).toContainText(/[\u0C80-\u0CFF]/) // in Kannada
  await page.getByTestId('elder.consent-yes').click()
  await expect(page.getByTestId('elder.screen')).toContainText('Hot dosa')
  await expect(page.getByTestId('elder.screen')).toContainText('Ravi')
  await readable(page)
  await page.getByTestId('elder.reply').click()
  await page.getByTestId('elder.send-yes').click()
  await expect.poll(() => rows('SELECT text FROM elder_note WHERE group_id = ?', group.id)).toHaveLength(1)
  await page.getByTestId('elder.back').click()

  const { items } = await get(ravi.page, `/groups/${group.id}/snaps`)
  expect(items.find((item: any) => item.kind === 'elder')).toMatchObject({ elder_name: 'Ajji', via: 'Asha' })
  await page.goto(`/g/${group.id}/ajji`)
  await expect(page.getByTestId('elder.nothing-new')).toContainText('No new news, so no call')
  await expect(page.getByTestId('elder.play')).toHaveCount(0)
  await expect(page.getByTestId('elder.answer')).toHaveCount(0)
})

test('R20 would like a call shows on the card', async ({ people }) => {
  const [asha, ravi] = people
  const group = await groupOf(people)
  await send(asha.page, 'post', `/groups/${group.id}/elder`, { name: 'Ajji', phone: '+91 55500 00004', lang: 'en', asked: true })
  await sendPhoto(ravi.page, { kind: 'snap', group, caption: 'Garden' })
  await asha.page.goto(`/g/${group.id}/ajji`)
  await asha.page.getByTestId('elder.play').click()
  await asha.page.getByTestId('elder.answer').click()
  await asha.page.getByTestId('elder.consent-yes').click()
  await asha.page.getByTestId('elder.call-me').click()
  await expect.poll(async () => (await get(ravi.page, `/groups/${group.id}/elder`)).wants_call).toBe(true)
  await ravi.page.goto(`/g/${group.id}/ajji`)
  await expect(ravi.page.getByTestId('elder.card')).toContainText('Ajji would like a call')
})

test('R18 R20 a no ends it, and the card does not say how a call went', async ({ people }) => {
  const [asha] = people
  const group = await groupOf(people)
  await send(asha.page, 'post', `/groups/${group.id}/elder`, { name: 'Ajji', phone: '+91 55500 00005', lang: 'en', asked: true })
  await asha.page.goto(`/g/${group.id}/ajji`)
  await asha.page.getByTestId('elder.play').click()
  await asha.page.getByTestId('elder.answer').click()
  await asha.page.getByTestId('elder.consent-no').click()
  await expect.poll(async () => (await get(asha.page, `/groups/${group.id}/elder`)).status).toBe('off')
  await asha.page.goto(`/g/${group.id}/ajji`)
  await expect(asha.page.getByTestId('elder.card')).toBeVisible()
  await expect(asha.page.getByTestId('elder.card')).not.toContainText(/answer|refused|declined|busy|failed/i)
})

test('R29 sizes: the form, the ringing phone and the news', async ({ people }) => {
  const [{ page }] = people
  const group = await groupOf(people)
  await page.goto(`/g/${group.id}/ajji`)
  await expect(page.getByTestId('elder.save')).toBeVisible()
  await sized(page, 'the form')
  await send(page, 'post', `/groups/${group.id}/elder`, { name: 'Ajji', phone: '+91 55500 00006', lang: 'kn', asked: true })
  await page.goto(`/g/${group.id}/ajji`)
  await expect(page.getByTestId('elder.play')).toBeVisible()
  await sized(page, 'the page')
  await page.getByTestId('elder.play').click()
  await expect(page.getByTestId('elder.answer')).toBeVisible()
  await sized(page, 'ringing')
  await page.getByTestId('elder.answer').click()
  await page.getByTestId('elder.consent-yes').click()
  await expect(page.getByTestId('elder.reply')).toBeVisible()
  await sized(page, 'the news')
})
