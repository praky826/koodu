/**
 * T4 in the browser. data-testids:
 *   plant.mini    the small plant on a card of Home, whose words name the stage
 *   plant.tile    on the group screen, opens plant.view, with plant.stage (the picture) and
 *                 plant.day-1 to plant.day-30; the one the plant is at has aria-current="step"
 *   quest.card    today's quest on the group screen, with data-state; it opens /quest/:id,
 *                 with quest.done and then quest.home
 * The plant grows a day on a date when everyone did a task (ROHIT.md, "How a plant grows").
 */
import type { Page } from '@playwright/test'
import { send } from './fixtures'
import { accessible, at, expect, get, groupOf, rows, run, setClock, test } from './helpers'

const now = (page: Page) => page.locator('[data-testid^="plant.day-"][aria-current=step]')

async function doQuest(page: Page, group: string) {
  await page.goto(`/g/${group}`)
  await page.getByTestId('quest.card').getByRole('button', { name: "Let's do it" }).click()
  await page.getByTestId('quest.done').click()
  await expect(page.getByTestId('quest.home')).toBeVisible()
}

test('R12 everyone has the same quest and only you see what you did', async ({ people }) => {
  const [asha, ravi] = people
  const group = await groupOf(people)
  const { title } = await get(asha.page, `/groups/${group.id}/quest`)
  for (const { page } of people) {
    await page.goto(`/g/${group.id}`)
    await expect(page.getByTestId('quest.card')).toContainText(title)
    await expect(page.getByTestId('quest.card')).toHaveAttribute('data-state', 'open')
  }
  await doQuest(asha.page, group.id)
  await asha.page.goto(`/g/${group.id}`)
  await expect(asha.page.getByTestId('quest.card')).toHaveAttribute('data-state', 'done')
  await ravi.page.goto(`/g/${group.id}`)
  await expect(ravi.page.getByTestId('quest.card')).toHaveAttribute('data-state', 'open')
  await expect(ravi.page.getByTestId('quest.card')).not.toContainText('Asha')
  await expect(ravi.page.locator('main')).not.toContainText('Asha did')
})

test('R12 a quest that asks for a story asks the same on the echo screen', async ({ people }) => {
  const [{ page }] = people
  const group = await groupOf(people)
  await get(page, `/groups/${group.id}/quest`) // makes today's
  const title = 'Tell the story of one family recipe & its cook'
  run("UPDATE quest SET action = 'memory', title = ? WHERE group_id = ?", title, group.id)
  await page.goto(`/quest/${group.id}`)
  await page.getByRole('button', { name: 'Record an echo' }).click()
  await expect(page).toHaveURL(/\/memories\/new\?/)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(title)
})

test('R11 the plant grows for everyone, live, once all did a task, and shows no names', async ({ people }) => {
  const [asha, ravi] = people
  const group = await groupOf(people)
  await ravi.page.goto(`/g/${group.id}`)
  await ravi.page.getByTestId('plant.tile').click()
  await expect(now(ravi.page)).toHaveAttribute('aria-label', 'Seed 1')
  await doQuest(asha.page, group.id)
  await ravi.page.waitForTimeout(3000)
  await expect(now(ravi.page)).toHaveAttribute('aria-label', 'Seed 1') // not without everyone
  await send(ravi.page, 'post', `/groups/${group.id}/quest/done`)
  await expect(now(ravi.page)).toHaveAttribute('aria-label', 'Sprout 2', { timeout: 25000 })
  await expect(ravi.page.getByTestId('plant.stage').locator('img').first()).toBeAttached()
  await expect(ravi.page.getByTestId('plant.view')).not.toContainText(/Asha|Ravi/)
})

test('R11 each stage has its own drawing', async ({ people }) => {
  const [{ page }] = people
  const group = await groupOf(people)
  const until = at(-1, '18:00').toISOString().slice(0, 10)
  const today = at(0, '18:00').toISOString().slice(0, 10)
  const drawings = new Set<string>()
  for (const [day, stage] of [[1, 'Seed'], [2, 'Sprout'], [7, 'Young'], [15, 'Established'], [30, 'Flourishing']] as const) {
    const pots = [{ day, best: day, g: 1, stem: 0, leaf: 0, branch: 0, wood: 0 }]
    run(
      'INSERT OR REPLACE INTO tulsi (group_id, pots_json, stage, last_date, started) VALUES (?, ?, 0, ?, ?)',
      group.id, JSON.stringify({ pots, missed: 0, until }), today, until,
    )
    await page.goto('/')
    await expect(page.getByTestId('core.group')).toContainText(new RegExp(stage, 'i'))
    drawings.add((await page.getByTestId('plant.mini').locator('img').first().getAttribute('src'))!)
    await page.goto(`/g/${group.id}/plant`)
    await expect(now(page)).toHaveAttribute('aria-label', `${stage} ${day}`)
    await expect(page.getByTestId('plant.stage').locator('img').first()).toBeAttached()
  }
  expect(drawings.size).toBe(5)
})

test('R12 tomorrow brings another quest and three other tasks', async ({ people }) => {
  const [{ page }] = people
  const group = await groupOf(people)
  const shown = async () => {
    const tasks = await get(page, `/groups/${group.id}/tasks`)
    expect(tasks).toHaveLength(3)
    await page.goto(`/g/${group.id}`)
    return page.getByTestId('quest.card').locator('h2').innerText()
  }
  const today = await shown()
  await setClock(page, at(1, '12:30'))
  expect(await shown()).not.toBe(today)
  expect(rows('SELECT DISTINCT task_id FROM task_day WHERE group_id = ?', group.id)).toHaveLength(6)
})

test('R29 the plant and the quest are easy to use', async ({ people }) => {
  const [{ page }] = people
  const group = await groupOf(people)
  await page.goto('/')
  await expect(page.getByTestId('plant.mini')).toBeVisible()
  await accessible(page, 'home')
  await page.goto(`/g/${group.id}`)
  await page.getByTestId('plant.tile').click()
  await expect(page.getByTestId('plant.view')).toBeVisible()
  await accessible(page, 'the plant')
  await page.goto(`/quest/${group.id}`)
  await expect(page.locator('main h1')).toBeVisible()
  await accessible(page, 'the quest')
})
