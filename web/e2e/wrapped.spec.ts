/**
 * T10 in the browser. The week is retold in pages, inside Echoes. data-testids:
 *   wraps.open      a finished week in the list at /memories?kind=wraps; opens /wrapped/:id
 *   wrapped.slide   the page on screen, with data-type: title, then laughs, loved, photo,
 *                   story, quest, grew ... and end;  quiet  when nothing happened
 *   wrapped.next    the next page
 */
import type { Page } from '@playwright/test'
import type { Person } from './fixtures'
import { send } from './fixtures'
import { at, expect, get, groupOf, openPhoto, readable, sendPhoto, setClock, sized, test } from './helpers'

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

/** Tap through to the last page. */
async function play(page: Page): Promise<string[]> {
  const slide = page.getByTestId('wrapped.slide')
  const seen: string[] = []
  await expect(slide).toBeVisible()
  for (let n = 0; n < 30; n++) {
    const type = (await slide.getAttribute('data-type'))!
    if (seen.at(-1) !== type) seen.push(type)
    if (type === 'end') break
    await page.getByTestId('wrapped.next').click()
    await page.waitForTimeout(150)
  }
  return seen
}

test('R14 it is in Echoes and plays from the first page to the last; one sent to the group is pinned', async ({ people }) => {
  const [asha, ravi] = people
  const group = await week(people)
  await asha.page.goto('/')
  await asha.page.getByTestId('dock.memories').click()
  await asha.page.getByTestId('memories.kind-wraps').click()
  await asha.page.getByTestId('wraps.open').click()
  await expect(asha.page).toHaveURL(new RegExp(`/wrapped/${group.id}\\?week=`))
  await expect(asha.page.getByTestId('wrapped.slide')).toHaveAttribute('data-type', 'title')
  const seen = await play(asha.page)
  expect(seen.slice(0, 3)).toEqual(['title', 'laughs', 'loved'])
  expect(seen.slice(-2)).toEqual(['grew', 'end'])
  // Each contributor has their best photo in the week itself, with a kind title.
  const { slides } = await get(asha.page, `/groups/${group.id}/wrapped`)
  const summary = slides.find((s: any) => s.type === 'summary')
  expect(summary.rows.map((row: any) => row.name).sort()).toEqual(['Asha', 'Ravi'])
  expect(summary.rows.every((row: any) => row.title)).toBe(true)
  await send(asha.page, 'post', `/groups/${group.id}/wrapped/pin`)
  await expect.poll(async () => (await get(ravi.page, `/groups/${group.id}/wrapped`)).pinned).toBe(true)
})

test('R14 the winning photo is shown with its caption', async ({ people }) => {
  const [{ page }] = people
  const group = await week(people)
  await page.goto(`/g/${group.id}/wrapped`)
  const slide = page.getByTestId('wrapped.slide')
  await expect(slide).toHaveAttribute('data-type', 'title')
  await page.getByTestId('wrapped.next').click()
  await expect(slide).toHaveAttribute('data-type', 'laughs')
  await expect(slide).toContainText('My dosa became a map')
  await expect.poll(() => slide.locator('img.wrap-photo').evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(0)
  await readable(page)
})

test('R29 sizes: every page of a wrap', async ({ people }) => {
  const [{ page }] = people
  const group = await week(people)
  await page.goto(`/g/${group.id}/wrapped`)
  for (let n = 0; n < 30; n++) {
    await expect(page.getByTestId('wrapped.slide')).toBeVisible()
    const type = (await page.getByTestId('wrapped.slide').getAttribute('data-type'))!
    await sized(page, type)
    if (type === 'end') break
    await page.getByTestId('wrapped.next').click()
  }
})

test('R14 before Saturday there is nothing to play', async ({ people }) => {
  const [{ page }] = people
  const group = await groupOf(people)
  const answer = await page.request.get(`/api/groups/${group.id}/wrapped`)
  expect(answer.status()).toBe(404)
  await page.goto('/memories?kind=wraps')
  await expect(page.getByTestId('wraps')).toContainText('Your first wrap arrives on Saturday evening')
  await expect(page.getByTestId('wraps.open')).toHaveCount(0)
})

test('R14 a week without photos is short', async ({ people }) => {
  const [{ page }] = people
  const group = await groupOf(people)
  await setClock(page, at(3, '20:00'))
  await page.goto(`/g/${group.id}/wrapped`)
  const seen = await play(page)
  expect(seen[0]).toBe('title')
  expect(seen.at(-1)).toBe('end')
  const types = (await get(page, `/groups/${group.id}/wrapped`)).slides.map((s: any) => s.type)
  expect(types).toContain('plant')
  expect(seen.filter((type) => ['laughs', 'loved', 'photo', 'story', 'quest'].includes(type))).toEqual([])
  await expect(page.locator('body')).not.toContainText(/no photos|nobody/i)
})
