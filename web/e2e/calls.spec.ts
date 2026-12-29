/**
 * T8 in the browser. data-testids:
 *   calls.tile     on the group screen: calls the whole group
 *   calls.screen   the call: calls.person (one per person in it), calls.leave and,
 *                  without LiveKit, calls.fake-label
 *   calls.ring     the full-screen ring with calls.join and calls.dismiss
 */
import { expect, get, groupOf, readable, rows, sized, test } from './helpers'

test('R13 R26 call the group, the other joins, everyone leaves, nothing is kept', async ({ people }) => {
  const [asha, ravi] = people
  const group = await groupOf(people)
  await ravi.page.goto('/')
  await expect(ravi.page.getByTestId('core.group')).toBeVisible()
  await asha.page.goto(`/g/${group.id}`)
  await asha.page.getByTestId('calls.tile').click()
  await expect(asha.page.getByTestId('calls.person')).toHaveCount(1)
  await expect(asha.page.getByTestId('calls.fake-label')).toBeVisible()
  await expect(asha.page.getByTestId('calls.ring')).toHaveCount(0) // it does not ring the caller

  const ring = ravi.page.getByTestId('calls.ring')
  await expect(ring).toBeVisible({ timeout: 25000 })
  await expect(ring).toContainText('Family')
  await expect(ring).not.toContainText('Asha') // nothing says who rang
  await readable(ravi.page)
  await ravi.page.getByTestId('calls.join').click()
  await expect(ravi.page.getByTestId('calls.person')).toHaveCount(2)
  await expect(asha.page.getByTestId('calls.person')).toHaveCount(2, { timeout: 25000 })
  await expect(asha.page.getByTestId('calls.screen')).toContainText('Ravi')
  await readable(asha.page)

  await ravi.page.getByTestId('calls.leave').click()
  await expect(ravi.page.getByTestId('calls.screen')).toHaveCount(0)
  await asha.page.getByTestId('calls.leave').click()
  await expect.poll(() => rows('SELECT * FROM live_presence WHERE group_id = ?', group.id)).toEqual([])
  expect((await get(asha.page, '/sync')).calls).toEqual([])
  for (const { page } of people) {
    await page.goto(`/g/${group.id}`)
    await expect(page.getByTestId('calls.tile')).toBeVisible()
    await expect(page.locator('body')).not.toContainText(/missed|joined|history/i)
  }
})

test('R13 dismissing the ring is silent and the call can still be joined', async ({ people }) => {
  const [asha, ravi] = people
  const group = await groupOf(people)
  await ravi.page.goto('/')
  await expect(ravi.page.getByTestId('core.group')).toBeVisible()
  await asha.page.goto(`/g/${group.id}`)
  await asha.page.getByTestId('calls.tile').click()
  await ravi.page.getByTestId('calls.dismiss').click({ timeout: 25000 })
  await expect(ravi.page.getByTestId('calls.ring')).toHaveCount(0)
  await expect(asha.page.locator('body')).not.toContainText(/declined|dismissed|busy/i)
  await ravi.page.goto(`/g/${group.id}`)
  await ravi.page.getByTestId('calls.tile').click()
  await expect(ravi.page.getByTestId('calls.person')).toHaveCount(2)
})

test('R13 the ring stops by itself when the call is over', async ({ people }) => {
  const [asha, ravi] = people
  const group = await groupOf(people)
  await ravi.page.goto('/')
  await expect(ravi.page.getByTestId('core.group')).toBeVisible()
  await asha.page.goto(`/g/${group.id}`)
  await asha.page.getByTestId('calls.tile').click()
  await expect(ravi.page.getByTestId('calls.ring')).toBeVisible({ timeout: 25000 })
  await expect(asha.page.getByTestId('calls.leave')).toBeVisible()
  await asha.page.getByTestId('calls.leave').click()
  await expect(ravi.page.getByTestId('calls.ring')).toHaveCount(0, { timeout: 25000 })
  await expect(ravi.page.locator('body')).not.toContainText(/missed/i)
  // An old notification opens the group and says nothing about it.
  await ravi.page.goto(`/g/${group.id}`)
  await expect(ravi.page.getByTestId('calls.tile')).toBeVisible()
  await expect(ravi.page.getByTestId('calls.ring')).toHaveCount(0)
  await expect(ravi.page.locator('body')).not.toContainText(/missed/i)
})

test('R13 when calls do not work it says so and nothing breaks', async ({ people }) => {
  const [{ page }] = people
  const group = await groupOf(people)
  await page.route('**/api/groups/*/call', (route) =>
    route.fulfill({ status: 503, json: { error: { code: 'unavailable', message_key: 'errors.unavailable' } } }))
  await page.goto(`/g/${group.id}`)
  await page.getByTestId('calls.tile').click()
  await expect(page.getByText('Calls are not available right now')).toBeVisible()
  await expect(page.getByTestId('calls.screen')).toHaveCount(0)
})

test('R29 sizes: the ring and the call', async ({ people }) => {
  const [asha, ravi] = people
  const group = await groupOf(people)
  await ravi.page.goto('/')
  await expect(ravi.page.getByTestId('core.group')).toBeVisible()
  await asha.page.goto(`/g/${group.id}`)
  await asha.page.getByTestId('calls.tile').click()
  await expect(ravi.page.getByTestId('calls.ring')).toBeVisible({ timeout: 25000 })
  await sized(ravi.page, 'the ring')
  await expect(asha.page.getByTestId('calls.person')).toHaveCount(1)
  await sized(asha.page, 'the call')
})
