/**
 * T4 in the browser. data-testids:
 *   plant.mini    the small plant in a row of My groups
 *   plant.scene   the plant on the group screen (an svg), which moves under a finger
 *   plant.tile    the plant's name and stage on it, opens plant.view, which shows the drawing (an svg)
 *                 and plant.stage, the name of the stage
 *   tasks.tile    on the group screen, opens three tasks.item, each with
 *                 data-done="true" or "false" and a tasks.done button
 */
import type { Locator } from '@playwright/test'
import { send } from './fixtures'
import { accessible, expect, get, groupOf, rows, run, setClock, at, test } from './helpers'
import { shape, type Pot } from '../src/ui/plant/shape'
import { tree } from '../src/ui/plant/tree'
import tasks from '../../content/tasks.en.json' with { type: 'json' }

const titles = new Map([...tasks.any, ...tasks.family].map((task) => [task.id, task.title]))

test('R12 everyone has the same three tasks and only you see what you did', async ({ people }) => {
  const [asha, ravi] = people
  const group = await groupOf(people)
  const today = await get(asha.page, `/groups/${group.id}/tasks`)
  expect(today).toHaveLength(3)
  for (const { page } of people) {
    await page.goto(`/g/${group.id}`)
    await page.getByTestId('tasks.tile').click()
    await expect(page.getByTestId('tasks.item')).toHaveCount(3)
    for (const [n, task] of today.entries())
      await expect(page.getByTestId('tasks.item').nth(n)).toContainText(titles.get(task.task_id)!)
  }
  const first = asha.page.getByTestId('tasks.item').first()
  await expect(first).toHaveAttribute('data-done', 'false')
  await first.getByTestId('tasks.done').click()
  await expect(first).toHaveAttribute('data-done', 'true')
  await expect(first).toContainText('Done')
  await ravi.page.goto(`/g/${group.id}`)
  await ravi.page.getByTestId('tasks.tile').click()
  await expect(ravi.page.getByTestId('tasks.item')).toHaveCount(3)
  for (const item of await ravi.page.getByTestId('tasks.item').all())
    await expect(item).toHaveAttribute('data-done', 'false')
  await expect(ravi.page.locator('main')).not.toContainText('Asha did')
})

test('R11 the plant grows for everyone, live, and shows no names or counts', async ({ people }) => {
  const [asha, ravi] = people
  const group = await groupOf(people)
  await ravi.page.goto(`/g/${group.id}`)
  await ravi.page.getByTestId('plant.tile').click()
  await expect(ravi.page.getByTestId('plant.stage')).toHaveText('Seed')
  await send(asha.page, 'post', `/groups/${group.id}/tasks/0/done`)
  await expect(ravi.page.getByTestId('plant.stage')).toHaveText('Sprout', { timeout: 25000 })
  await expect(ravi.page.getByTestId('plant.view').locator('svg').first()).toBeVisible()
  await expect(ravi.page.getByTestId('plant.view')).not.toContainText(/Asha|Ravi/)
})

const NONE = { light: false, dew: false, wet: false }
const pot = (g: number): Pot => ({ g, stem: g * 0.2, leaf: g * 0.2, branch: g * 0.15, wood: g * 0.05 })

/** Save a plant as if it had grown to this on days gone by. */
function plantOf(group: string, pots: Pot[]) {
  run('DELETE FROM plant WHERE group_id = ?', group)
  run('DELETE FROM plant_seen WHERE group_id = ?', group)
  run('INSERT INTO plant (group_id, state_json) VALUES (?, ?)', group, JSON.stringify({ pots, last: null, today: null }))
}

test('R11 no stem, leaf or flower ever gets smaller, and a full plant is not too much to draw', () => {
  for (const seed of [1, 77, 123456]) {
    let before = shape(pot(0), seed, 0, 0)
    for (let g = 5; g <= 885; g += 5) { // the most a pot can hold: 799 and one best day
      const now = shape(pot(g), seed, 0, 0)
      const size = new Map(now.leaves.map((leaf) => [leaf.id, leaf.len]))
      expect(before.leaves.filter((leaf) => !(size.get(leaf.id)! >= leaf.len - 1e-9)), `at ${g}`).toEqual([])
      expect(now.stems.length).toBeGreaterThanOrEqual(before.stems.length)
      expect(now.spikes.length).toBeGreaterThanOrEqual(before.spikes.length)
      before = now
    }
    expect(before.leaves.length).toBeGreaterThan(300)
    expect(before.leaves.length).toBeLessThan(900)
    expect(shape(pot(885), seed, 0, 0)).toEqual(before) // the same every time
  }
})

test('R11 no part of an apple tree ever gets smaller either', () => {
  for (const seed of [1, 77, 123456]) {
    let before = tree(pot(0), seed, 0, 0)
    for (let g = 5; g <= 885; g += 5) {
      const now = tree(pot(g), seed, 0, 0)
      const size = new Map(now.leaves.map((leaf) => [leaf.id, leaf.len]))
      const ripe = new Map(now.fruits.map((fruit) => [fruit.id, fruit.ripe]))
      expect(before.leaves.filter((leaf) => !(size.get(leaf.id)! >= leaf.len - 1e-9)), `at ${g}`).toEqual([])
      expect(before.fruits.filter((fruit) => !(ripe.get(fruit.id)! >= fruit.ripe)), `at ${g}`).toEqual([])
      expect(now.stems.length).toBeGreaterThanOrEqual(before.stems.length)
      if (g < 500) expect([...ripe.values()].filter(Boolean)).toEqual([]) // apples are for the last stage
      before = now
    }
    expect(before.leaves.length).toBeGreaterThan(300)
    expect(before.leaves.length).toBeLessThan(900)
    expect(before.fruits.filter((fruit) => fruit.ripe === 1).length).toBeGreaterThan(20)
    expect(tree(pot(885), seed, 0, 0)).toEqual(before)
  }
})

for (const type of ['family', 'friends'])
  test(`R11 the smallest active day changes the drawing (${type})`, async ({ people }) => {
    const [{ page }] = people
    const group = await groupOf(people, 'Ours', type)
    const drawings = new Set<string>()
    let days = 0
    for (let g = 0; g <= 800; g += 20, days++) {
      plantOf(group.id, [pot(g)])
      await page.goto(`/g/${group.id}`)
      await page.getByTestId('plant.tile').click()
      const art = page.getByTestId('plant.view').locator('svg .grow')
      await expect(art).toBeVisible()
      drawings.add(await art.innerHTML())
    }
    expect(drawings.size).toBe(days)
  })

test('R11 each stage has its own drawing, and a full pot stays beside a new one', async ({ people }) => {
  const [{ page }] = people
  const group = await groupOf(people)
  const drawings = new Set<string>()
  const stages = [[[0], 'Seed'], [[1], 'Sprout'], [[90], 'Young plant'], [[250], 'Full plant'], [[500], 'Flowering'], [[820, 25], 'Flowering']] as const
  for (const [pots, stage] of stages) {
    plantOf(group.id, pots.map(pot))
    await page.goto(`/g/${group.id}`)
    await page.getByTestId('plant.tile').click()
    await expect(page.getByTestId('plant.stage')).toHaveText(stage)
    const art = page.getByTestId('plant.view').locator('svg').first()
    await expect(art.locator('.grow')).toHaveCount(pots.length)
    drawings.add(await art.innerHTML())
    await page.goto('/')
    await expect(page.getByTestId('plant.mini').locator('svg')).toBeVisible()
  }
  expect(drawings.size).toBe(stages.length)
})

test('R11 friends grow an apple tree, and a family a tulsi', async ({ people }) => {
  const [{ page }] = people
  const family = await groupOf(people)
  const friends = await groupOf(people, 'College', 'friends')
  const stages = [[0, 'Seed'], [1, 'Sprout'], [90, 'Young tree'], [250, 'Full tree'], [500, 'Fruiting']] as const
  const art = page.getByTestId('plant.scene').locator('.grow')
  for (const [g, stage] of stages) {
    for (const group of [family, friends]) plantOf(group.id, [pot(g)])
    await page.goto(`/g/${friends.id}`)
    await expect(page.getByTestId('plant.tile')).toContainText(stage)
    const apple = await art.innerHTML()
    await page.goto(`/g/${family.id}`)
    await expect(art).toBeVisible()
    expect(await art.innerHTML()).not.toBe(apple)
  }
  await page.goto('/')
  await expect(page.getByTestId('core.group').filter({ hasText: 'College' })).toContainText('Fruiting')
  await expect(page.getByTestId('core.group').filter({ hasText: 'Family' })).toContainText('Flowering')
})

test('R11 a task is seen as water while someone watches, then only as wet soil', async ({ people }) => {
  const [asha, ravi] = people
  const group = await groupOf(people)
  plantOf(group.id, [pot(120)])
  await ravi.page.goto(`/g/${group.id}`)
  await ravi.page.getByTestId('plant.tile').click()
  const art = ravi.page.getByTestId('plant.view').locator('svg')
  await expect(art.locator('.grow')).toBeVisible()
  await expect(art.locator('[class^="fx-"], .motes')).toHaveCount(0)
  await send(asha.page, 'post', `/groups/${group.id}/tasks/0/done`)
  await expect(art.locator('.fx-water')).toHaveCount(1, { timeout: 5000 })
  await expect(art.locator('.fx-water')).toHaveCount(0, { timeout: 5000 })
  expect((await get(ravi.page, `/groups/${group.id}/plant`)).today).toEqual({ ...NONE, wet: true })
})

test('the plant fills the group screen, above a bar with Call, Snaps and Tasks', async ({ people }) => {
  const [{ page }] = people
  const group = await groupOf(people)
  await page.goto(`/g/${group.id}`)
  await expect(page.getByTestId('plant.scene').locator('svg')).toBeVisible()
  await expect(page.getByTestId('tasks.tile')).toContainText('left today')
  const box = async (id: string) => (await page.getByTestId(id).boundingBox())!
  const plant = await box('plant.scene')
  expect(plant.x + plant.width / 2).toBeCloseTo(page.viewportSize()!.width / 2, 0)
  const items = [await box('calls.tile'), await box('photos.tile'), await box('tasks.tile')]
  for (const item of items) {
    expect(item.y).toBeGreaterThanOrEqual(plant.y + plant.height)
    expect(item.y + item.height).toBeCloseTo(page.viewportSize()!.height, 0) // one bar, at the bottom
  }
  // the round camera button is the middle of the bar, right above the word Snaps
  const camera = await box('photos.shoot')
  expect(camera.x + camera.width / 2).toBeCloseTo(page.viewportSize()!.width / 2, 0)
  expect(camera.y + camera.height).toBeLessThanOrEqual(items[1].y + 1)
  expect(plant.height).toBeGreaterThan(page.viewportSize()!.height / 2)
  expect(items[0].x).toBeLessThan(items[1].x)
  expect(items[1].x).toBeLessThan(items[2].x)
})

test('the plant bends under a finger and springs back, and nothing is sent', async ({ people }) => {
  const [{ page }] = people
  const group = await groupOf(people)
  plantOf(group.id, [pot(300)])
  await page.goto(`/g/${group.id}`)
  const bush = page.getByTestId('plant.scene').locator('.bush')
  await expect(bush).toBeVisible()
  const lean = () => bush.evaluate((el: SVGGElement) => Number(/skewX\((.+)deg/.exec(el.style.transform)?.[1] ?? 0))
  expect(await lean()).toBe(0)
  const sent: string[] = []
  page.on('request', (request) => request.method() !== 'GET' && sent.push(request.url()))
  const { x, y, width, height } = (await bush.boundingBox())!
  await page.mouse.move(x + width / 2, y + height / 2)
  await page.mouse.down()
  await expect(page.locator('.touch-leaf').first()).toBeAttached()
  await page.mouse.move(x + width / 2 + 80, y + height / 2, { steps: 8 })
  await expect.poll(lean).toBeLessThan(-8) // a negative skew leans the top to the right
  await page.mouse.up()
  await expect.poll(lean).toBe(0)
  await expect(page.locator('.touch-leaf')).toHaveCount(0)
  await expect(page.getByTestId('plant.view')).toHaveCount(0)
  expect(sent).toEqual([])
})

test('R12 tomorrow brings three others', async ({ people }) => {
  const [{ page }] = people
  const group = await groupOf(people)
  const shown = async () => {
    await page.goto(`/g/${group.id}`)
    await page.getByTestId('tasks.tile').click()
    await expect(page.getByTestId('tasks.item')).toHaveCount(3)
    return page.getByTestId('tasks.item').allInnerTexts()
  }
  const today = await shown()
  await setClock(page, at(1, '12:30'))
  const tomorrow = await shown()
  expect(tomorrow.filter((text) => today.includes(text))).toEqual([])
  expect(rows('SELECT DISTINCT task_id FROM task_day WHERE group_id = ?', group.id)).toHaveLength(6)
})

test('R29 the plant and the tasks are easy to use', async ({ people }) => {
  const [{ page }] = people
  const group = await groupOf(people)
  await page.goto('/')
  await expect(page.getByTestId('plant.mini')).toBeVisible()
  await accessible(page)
  await page.goto(`/g/${group.id}`)
  await page.getByTestId('plant.tile').click()
  await expect(page.getByTestId('plant.view')).toBeVisible()
  await accessible(page)
  await page.goto(`/g/${group.id}`)
  await page.getByTestId('tasks.tile').click()
  await expect(page.getByTestId('tasks.item')).toHaveCount(3)
  await accessible(page)
})

test('on a laptop the app is inside a phone, pop-ups too, and a phone still gets the full screen', async ({ people }) => {
  const [{ page }] = people
  const group = await groupOf(people)
  await page.setViewportSize({ width: 1366, height: 768 })
  await page.goto(`/g/${group.id}`)
  await expect(page.getByTestId('plant.scene').locator('svg')).toBeVisible()
  const phone = (await page.locator('body').boundingBox())!
  expect(phone.width).toBe(390)
  expect(phone.x + phone.width / 2).toBeCloseTo(1366 / 2, 0)
  expect(phone.y + phone.height).toBeLessThan(768)
  // the drawn phone is exactly as wide as the app in it
  const drawn = await page.evaluate(() => {
    const { boxSizing, width } = getComputedStyle(document.documentElement, '::before')
    return [boxSizing, width]
  })
  expect(drawn).toEqual(['border-box', '390px'])
  const inside = async (what: Locator) => {
    const box = (await what.boundingBox())!
    expect(box.x).toBeGreaterThanOrEqual(phone.x - 1)
    expect(box.x + box.width).toBeLessThanOrEqual(phone.x + phone.width + 1)
    expect(box.y).toBeGreaterThanOrEqual(phone.y - 1)
    expect(box.y + box.height).toBeLessThanOrEqual(phone.y + phone.height + 1)
  }
  await inside(page.getByTestId('core.menu'))
  await inside(page.getByTestId('photos.shoot'))
  await page.getByTestId('tasks.tile').click()
  await inside(page.locator('dialog[open]'))
  await page.keyboard.press('Escape')
  await page.getByTestId('calls.tile').click()
  await page.getByTestId('calls.start').click()
  await inside(page.getByTestId('calls.screen'))
  // The page inside the phone scrolls; the window around it does not.
  await page.reload()
  await page.getByTestId('core.member').last().scrollIntoViewIfNeeded()
  await inside(page.getByTestId('core.member').last())
  await inside(page.getByTestId('core.menu'))
  expect(await page.evaluate(() => document.documentElement.scrollTop)).toBe(0)
  await page.setViewportSize({ width: 390, height: 844 })
  expect(await page.locator('body').evaluate((body) => body.getBoundingClientRect().width)).toBe(390)
  expect((await page.getByTestId('core.menu').boundingBox())!.x).toBe(0)
})

test('R11 the tulsi looks different on each of its 30 days, and bigger', async ({ people }) => {
  const [{ page }] = people
  const group = await groupOf(people)
  const drawings = new Set<string>()
  let before = 0
  for (let day = 1; day <= 30; day++) {
    const now = pot(Math.min(800, day * 27))
    plantOf(group.id, [now])
    await page.goto(`/g/${group.id}`)
    const art = page.getByTestId('plant.scene').locator('svg .grow')
    await expect(art).toBeVisible()
    drawings.add(await art.innerHTML())
    const { leaves, spikes } = shape(now, 1, 0, 0)
    const size = [...leaves, ...spikes].reduce((sum, part) => sum + part.len, 0)
    expect(size).toBeGreaterThan(before * 1.01)
    before = size
  }
  expect(drawings.size).toBe(30)
})

test('R11 a quiet day shows one cause, in words and in the drawing, until someone does something', async ({ people }) => {
  const [{ page }] = people
  const group = await groupOf(people)
  const words = { thirst: 'Dry soil', sun: 'Harsh sun', pests: 'Pests', wind: 'Strong wind', cold: 'Cold night' }
  const today = (await get(page, '/sync')).world.now.slice(0, 10)
  const drawings = new Set<string>()
  const art = page.getByTestId('plant.scene').locator('svg .grow')
  for (const [cause, word] of Object.entries(words)) {
    plantOf(group.id, [pot(400)])
    const state = { pots: [pot(400)], last: null, today: null, checked: today, trouble: { cause, day: today } }
    run('UPDATE plant SET state_json = ? WHERE group_id = ?', JSON.stringify(state), group.id)
    await page.goto(`/g/${group.id}`)
    await expect(page.getByTestId('plant.trouble')).toContainText(word)
    drawings.add(await art.innerHTML())
  }
  await page.getByTestId('plant.tile').click()
  await expect(page.getByTestId('plant.why')).toContainText(words.cold)
  await accessible(page)
  await page.keyboard.press('Escape')
  await send(page, 'post', `/groups/${group.id}/tasks/0/done`)
  await page.reload()
  await expect(art).toBeVisible()
  await expect(page.getByTestId('plant.trouble')).toHaveCount(0)
  drawings.add(await art.innerHTML())
  expect(drawings.size).toBe(6)
})
