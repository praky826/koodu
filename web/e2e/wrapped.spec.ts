/**
 * T10 in the browser. data-testids:
 *   wrapped.tile    on the group screen, opens /g/:id/wrapped
 *   wrapped.slide   the slide on screen, with data-type as in GET /groups/{g}/wrapped
 *   wrapped.next    the next slide;  "Send to group" is a button on the summary
 *   wrapped.pinned  on the Snaps screen once it was sent to the group
 */
import type { Page } from '@playwright/test'
import type { Person } from './fixtures'
import { send } from './fixtures'
import { accessible, at, expect, get, groupOf, openPhoto, sendPhoto, setClock, test } from './helpers'

/** Asha's snap made Ravi laugh, Ravi's got a heart, and it is Saturday 20:00. */
async function week(people: [Person, Person]) {
  const [asha, ravi] = people
  const group = await groupOf(people)
  const dosa = await sendPhoto(asha.page, { kind: 'snap', group, caption: 'My dosa became a map' })
  const walk = await sendPhoto(ravi.page, { kind: 'snap', group, caption: 'Out for a walk' })
  await openPhoto(ravi.page, dosa)
  await send(ravi.page, 'put', `/photos/${dosa}/reactions`, { laugh: true, heart: false })
  await openPhoto(asha.page, walk)
  await send(asha.page, 'put', `/photos/${walk}/reactions`, { laugh: false, heart: true })
  await setClock(asha.page, at(3, '20:00'))
  return group
}

/** Tap through to the summary. Slides may also move on by themselves. */
async function play(page: Page): Promise<string[]> {
  const slide = page.getByTestId('wrapped.slide')
  const seen: string[] = []
  await expect(slide).toBeVisible()
  for (let n = 0; n < 30; n++) {
    const type = (await slide.getAttribute('data-type'))!
    if (seen.at(-1) !== type) seen.push(type)
    if (type === 'summary') break
    await page.getByTestId('wrapped.next').click()
    await page.waitForTimeout(150)
  }
  return seen
}

test('R14 it plays from the first slide to the summary and can be sent to the group', async ({ people }) => {
  const [asha, ravi] = people
  const group = await week(people)
  await asha.page.goto(`/g/${group.id}`)
  await asha.page.getByTestId('wrapped.tile').click()
  await expect(asha.page).toHaveURL(new RegExp(`/g/${group.id}/wrapped$`))
  await expect(asha.page.getByTestId('wrapped.slide')).toHaveAttribute('data-type', 'intro')
  expect(await play(asha.page)).toEqual(['intro', 'laughs', 'loved', 'person', 'plant', 'summary'])
  await expect(asha.page.getByTestId('wrapped.slide')).toContainText('Asha')
  await expect(asha.page.getByTestId('wrapped.slide')).toContainText('Ravi')
  await asha.page.getByRole('button', { name: 'Send to group' }).click()
  await expect.poll(async () => (await get(ravi.page, `/groups/${group.id}/wrapped`)).pinned).toBe(true)
})

test('R14 the winning photo is shown with its caption', async ({ people }) => {
  const [{ page }] = people
  const group = await week(people)
  await page.goto(`/g/${group.id}/wrapped`)
  const slide = page.getByTestId('wrapped.slide')
  await expect(slide).toHaveAttribute('data-type', 'intro')
  await page.getByTestId('wrapped.next').click()
  await expect(slide).toHaveAttribute('data-type', 'laughs')
  await expect(slide).toContainText('My dosa became a map')
  await expect.poll(() => slide.locator('img').evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(0)
  await accessible(page)
})

test('R14 before Saturday there is nothing to play', async ({ people }) => {
  const [{ page }] = people
  const group = await groupOf(people)
  const answer = await page.request.get(`/api/groups/${group.id}/wrapped`)
  expect(answer.status()).toBe(404)
  await page.goto(`/g/${group.id}`)
  await expect(page.getByTestId('wrapped.tile')).toBeVisible()
  await page.goto(`/g/${group.id}/wrapped`)
  await page.waitForTimeout(1000)
  await expect(page.getByTestId('wrapped.slide')).toHaveCount(0)
})

test('R14 a week without photos is short', async ({ people }) => {
  const [{ page }] = people
  const group = await groupOf(people)
  await setClock(page, at(3, '20:00'))
  await page.goto(`/g/${group.id}/wrapped`)
  const seen = await play(page).catch(() => [] as string[])
  const types = (await get(page, `/groups/${group.id}/wrapped`)).slides.map((s: any) => s.type)
  expect(types).toContain('plant')
  expect(seen.filter((type) => ['laughs', 'loved', 'person'].includes(type))).toEqual([])
  await expect(page.locator('body')).not.toContainText(/no photos|nobody/i)
})
