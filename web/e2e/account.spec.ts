/**
 * T13 in the browser. data-testids:
 *   core.member         a row of /g/:id/people. Another person's opens a sheet with
 *                       account.block, account.report and, for the group's creator,
 *                       account.remove
 *   account.leave       on your own row there
 *   account.confirm     the second tap that any of these and deleting need
 *   account.report      also on an open photo, a reply and a story; opens account.reason
 *                       (a text box) and account.send-report
 *   account.delete      in Settings; asks for account.pin, then account.confirm
 *   account.privacy     in Settings, a link to /privacy
 */
import { newBrowser, PIN } from './fixtures'
import { expect, get, groupOf, readable, rows, sendPhoto, sized, test } from './helpers'

test('R27 block someone from the member list, without telling them', async ({ people }) => {
  const [asha, ravi] = people
  const group = await groupOf(people)
  await asha.page.goto(`/g/${group.id}/people`)
  await asha.page.getByTestId('core.member').filter({ hasText: 'Ravi' }).click()
  await asha.page.getByTestId('account.block').click()
  await asha.page.getByTestId('account.confirm').click()
  await expect.poll(() => rows('SELECT blocked_id FROM block WHERE user_id = ?', asha.id)).toEqual([{ blocked_id: ravi.id }])
  await asha.page.goto(`/g/${group.id}/people`)
  await expect(asha.page.getByTestId('core.member')).toHaveCount(1)
  await ravi.page.goto(`/g/${group.id}/people`)
  await expect(ravi.page.getByTestId('core.member')).toHaveCount(1)
  await expect(ravi.page.locator('body')).not.toContainText(/block(ed)? you/i)
})

test('R27 the creator removes a member; others are not offered it', async ({ newPerson }) => {
  const [asha, ravi, divya] = [await newPerson('Asha'), await newPerson('Ravi'), await newPerson('Divya')]
  const group = await groupOf([asha, ravi, divya])
  await ravi.page.goto(`/g/${group.id}/people`)
  await ravi.page.getByTestId('core.member').filter({ hasText: 'Divya' }).click()
  await expect(ravi.page.getByTestId('account.block')).toBeVisible()
  await expect(ravi.page.getByTestId('account.remove')).toHaveCount(0)
  await asha.page.goto(`/g/${group.id}/people`)
  await asha.page.getByTestId('core.member').filter({ hasText: 'Divya' }).click()
  await expect(asha.page.getByTestId('account.remove')).toBeVisible()
  await readable(asha.page)
  await asha.page.getByTestId('account.remove').click()
  await asha.page.getByTestId('account.confirm').click()
  await expect.poll(async () => (await get(divya.page, '/groups')).length).toBe(0)
  await expect(ravi.page.getByTestId('core.count')).toHaveText('People: 2', { timeout: 25000 })
})

test('R27 leave a group', async ({ people }) => {
  const [asha, ravi] = people
  const group = await groupOf(people)
  await ravi.page.goto(`/g/${group.id}/people`)
  await ravi.page.getByTestId('account.leave').click()
  await ravi.page.getByTestId('account.confirm').click()
  await expect.poll(async () => (await get(ravi.page, '/groups')).length).toBe(0)
  await ravi.page.goto('/')
  await expect(ravi.page.getByTestId('home.create')).toBeVisible()
  await expect(ravi.page.getByTestId('core.group')).toHaveCount(0)
  expect((await get(asha.page, `/groups/${group.id}`)).count).toBe(1)
})

test('R27 report an open photo', async ({ people }) => {
  const [asha, ravi] = people
  const group = await groupOf(people)
  const photo = await sendPhoto(asha.page, { kind: 'snap', group })
  await ravi.page.goto(`/g/${group.id}/snaps`)
  await ravi.page.getByTestId('photos.snap').click()
  await ravi.page.getByTestId('photos.viewer').getByTestId('account.report').click()
  await ravi.page.getByTestId('account.reason').fill('Not kind')
  await ravi.page.getByTestId('account.send-report').click()
  await expect
    .poll(() => rows('SELECT kind, ref_id, reason FROM report WHERE reporter_id = ?', ravi.id))
    .toEqual([{ kind: 'photo', ref_id: photo, reason: 'Not kind' }])
})

test('R27 delete the account with the PIN', async ({ people }) => {
  const [asha, ravi] = people
  await groupOf(people)
  const { page } = asha
  await page.goto('/settings')
  await page.getByTestId('account.delete').click()
  await page.getByTestId('account.pin').fill('000000')
  await page.getByTestId('account.confirm').click()
  await expect(page.getByRole('alert')).toBeVisible()
  expect((await page.request.get('/api/me')).status()).toBe(200)
  await page.getByTestId('account.pin').fill(PIN)
  await readable(page)
  await page.getByTestId('account.confirm').click()
  await expect(page.getByTestId('welcome.signin')).toBeVisible()
  expect(rows('SELECT id FROM app_user WHERE id = ?', asha.id)).toEqual([])
  expect((await get(ravi.page, '/groups'))[0].count).toBe(1)
})

test('R27 the privacy page is short, plain and open to everyone', async ({ browser, people }) => {
  const [{ page }] = people
  await page.goto('/settings')
  await page.getByTestId('account.privacy').click()
  await expect(page).toHaveURL(/\/privacy$/)
  const stranger = await newBrowser(browser)
  await stranger.page.goto('/privacy')
  const text = stranger.page.locator('main')
  // Who sees a photo, that calls are recorded, whose service it is, and how to leave.
  for (const word of [/Sarvam/, /photo/i, /record/i, /delete/i, /days?/i]) await expect(text).toContainText(word)
  await expect(text).not.toContainText(/disappears? forever|not recorded/i)
  await readable(stranger.page)
  await stranger.context.close()
})

test('R29 sizes: the choices about a person, deleting the account and the privacy page', async ({ people }) => {
  const [{ page }] = people
  const group = await groupOf(people)
  await page.goto(`/g/${group.id}/people`)
  await page.getByTestId('core.member').filter({ hasText: 'Ravi' }).click()
  await expect(page.getByTestId('account.remove')).toBeVisible()
  await sized(page, 'a person')
  await page.goto('/settings')
  await page.getByTestId('account.delete').click()
  await sized(page, 'deleting the account')
  await page.goto('/privacy')
  await expect(page.locator('main p').first()).toBeVisible()
  await sized(page, 'privacy')
})
