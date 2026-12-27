/**
 * T4 in the browser. data-testids:
 *   plant.mini    the small plant in a row of My groups
 *   plant.tile    on the group screen, opens plant.view, which shows the drawing (an svg)
 *                 and plant.stage, the name of the stage
 *   tasks.tile    on the group screen, opens three tasks.item, each with
 *                 data-done="true" or "false" and a tasks.done button
 */
import { send } from './fixtures'
import { accessible, expect, get, groupOf, rows, run, setClock, at, test } from './helpers'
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

test('R11 every single drop changes the drawing', async ({ people }) => {
  const [{ page }] = people
  const group = await groupOf(people)
  const drawings = new Set<string>()
  for (let drops = 0; drops <= 30; drops++) {
    run('DELETE FROM plant_day WHERE group_id = ?', group.id)
    run('INSERT INTO plant_day (group_id, local_date, drops) VALUES (?, ?, ?)', group.id, '2026-01-01', drops)
    await page.goto(`/g/${group.id}`)
    await page.getByTestId('plant.tile').click()
    const art = page.getByTestId('plant.view').locator('svg .grow')
    await expect(art).toBeVisible()
    drawings.add(await art.innerHTML())
  }
  expect(drawings.size).toBe(31)
})

test('R11 each stage has its own drawing', async ({ people }) => {
  const [{ page }] = people
  const group = await groupOf(people)
  const drawings = new Set<string>()
  for (const [drops, stage] of [[0, 'Seed'], [1, 'Sprout'], [6, 'Young plant'], [15, 'Full plant'], [30, 'Flowering']] as const) {
    run('DELETE FROM plant_day WHERE group_id = ?', group.id)
    // One or two drops a day, on days gone by.
    for (let left: number = drops, day = 1; left > 0; day++, left -= 2) {
      const date = new Date(at(-day, '12:00')).toISOString().slice(0, 10)
      run('INSERT INTO plant_day (group_id, local_date, drops) VALUES (?, ?, ?)', group.id, date, Math.min(2, left))
    }
    await page.goto(`/g/${group.id}`)
    await page.getByTestId('plant.tile').click()
    await expect(page.getByTestId('plant.stage')).toHaveText(stage)
    drawings.add(await page.getByTestId('plant.view').locator('svg').first().innerHTML())
    await page.goto('/')
    await expect(page.getByTestId('plant.mini').locator('svg')).toBeVisible()
  }
  expect(drawings.size).toBe(5)
})

test('the plant is centered on the group screen, above Call, Snaps and Tasks', async ({ people }) => {
  const [{ page }] = people
  const group = await groupOf(people)
  await page.goto(`/g/${group.id}`)
  await expect(page.getByTestId('plant.tile').locator('svg')).toBeVisible()
  await expect(page.getByTestId('tasks.tile')).toContainText('left today')
  const box = async (id: string) => (await page.getByTestId(id).boundingBox())!
  const plant = await box('plant.tile')
  expect(plant.x + plant.width / 2).toBeCloseTo(page.viewportSize()!.width / 2, 0)
  const items = [await box('calls.tile'), await box('photos.tile'), await box('tasks.tile')]
  for (const item of items) {
    expect(item.y).toBeGreaterThanOrEqual(plant.y + plant.height)
    expect(item.y).toBeCloseTo(items[0].y, 0)
  }
  expect(items[0].x).toBeLessThan(items[1].x)
  expect(items[1].x).toBeLessThan(items[2].x)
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
