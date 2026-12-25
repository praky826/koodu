/**
 * T7 in the browser. data-testids:
 *   stories.question   this week's question
 *   stories.answer     the text box;  stories.closer  opens the second version, with
 *                      stories.closer-text and stories.closer-to (a select: closest, close)
 *   stories.preview    who gets which version, before stories.post
 *   stories.circles    opens the list of people: stories.circle-row, each with a select
 *   stories.card       a story shared with you, with stories.love (aria-pressed),
 *                      stories.reply (text box, after tapping "Reply") and stories.send-reply
 */
import { send } from './fixtures'
import { accessible, expect, get, groupOf, test } from './helpers'
import bank from '../../content/questions.en.json' with { type: 'json' }

const tell = (page: Parameters<typeof send>[0], text: string, more = {}) => send(page, 'post', '/stories', { text, ...more })

test('R15 R16 R17 write two versions, see who gets which, unlock the others', async ({ newPerson }) => {
  const [asha, ravi, divya] = [await newPerson('Asha'), await newPerson('Ravi'), await newPerson('Divya')]
  await groupOf([asha, ravi, divya])
  await tell(ravi.page, 'We slept on the terrace')
  const { page } = asha
  await page.goto('/')
  await page.getByRole('link', { name: 'Stories' }).click()
  const { question_id } = await get(page, '/stories/week')
  const question = bank.questions.find((q) => q.id === question_id)!.text
  await expect(page.getByTestId('stories.question')).toContainText(question)
  const card = page.getByTestId('stories.card')
  await expect(card).toContainText('Ravi')
  await expect(card).toContainText('Share yours to read it')
  await expect(page.locator('body')).not.toContainText('terrace')

  // Everyone starts in Wider; move Ravi to Closest.
  await page.getByTestId('stories.circles').click()
  const people = page.getByTestId('stories.circle-row')
  await expect(people).toHaveCount(2)
  const level = people.filter({ hasText: 'Ravi' }).getByRole('combobox')
  await expect(level).toHaveValue('wider')
  await level.selectOption('closest')
  await expect
    .poll(async () => (await get(page, '/stories/circles')).find((p: any) => p.name === 'Ravi').level)
    .toBe('closest')

  await page.goto('/stories')
  await page.getByTestId('stories.answer').fill('At my grandmother’s house')
  await page.getByTestId('stories.closer').click()
  await page.getByTestId('stories.closer-text').fill('In her lap, listening to rain')
  await page.getByTestId('stories.closer-to').selectOption('closest')
  await expect(page.getByTestId('stories.preview')).toContainText('Ravi')
  await expect(page.getByTestId('stories.preview')).toContainText('Divya')
  await page.getByTestId('stories.post').click()
  await expect(card).toContainText('We slept on the terrace')
  await expect(page.getByText('Share yours to read it')).toHaveCount(0)

  // Two people, two versions, the same screen.
  const screens = []
  for (const [person, text] of [[ravi, 'In her lap, listening to rain'], [divya, 'At my grandmother’s house']] as const) {
    if (person === divya) await tell(divya.page, 'Mine')
    await person.page.goto('/stories')
    const theirs = person.page.getByTestId('stories.card').filter({ hasText: 'Asha' })
    await expect(theirs).toHaveCount(1)
    await expect(theirs).toContainText(text)
    await expect(person.page.locator('main')).not.toContainText(/another version|closer version/i)
    screens.push((await theirs.innerHTML()).replace(text, '').replace(/[0-9a-f]{32}|_r_\w+_/g, ''))
  }
  expect(screens[0]).toBe(screens[1])
})

test('R17 love and reply go to the author', async ({ people }) => {
  const [asha, ravi] = people
  await groupOf(people)
  await tell(asha.page, 'The day we went to Mysuru')
  await tell(ravi.page, 'Mine')
  await ravi.page.goto('/stories')
  const card = ravi.page.getByTestId('stories.card')
  await card.getByTestId('stories.love').click()
  await expect(card.getByTestId('stories.love')).toHaveAttribute('aria-pressed', 'true')
  await card.getByRole('button', { name: 'Reply' }).click()
  await card.getByTestId('stories.reply').fill('I remember the rain')
  await card.getByTestId('stories.send-reply').click()
  await expect.poll(async () => (await get(asha.page, '/inbox')).length).toBe(1)
  expect((await get(asha.page, '/inbox'))[0]).toMatchObject({ on: 'story', text: 'I remember the rain' })
  await ravi.page.reload()
  await expect(ravi.page.getByTestId('stories.love')).toHaveAttribute('aria-pressed', 'true')
})

test('R24 a story in another language has See translation under it', async ({ people }) => {
  const [asha, ravi] = people
  await groupOf(people)
  await send(asha.page, 'patch', '/me', { lang: 'kn' })
  await tell(asha.page, 'ಅಜ್ಜಿ ಮನೆ')
  await tell(ravi.page, 'Mine')
  await ravi.page.goto('/stories')
  await expect(ravi.page.getByTestId('stories.card')).toContainText('ಅಜ್ಜಿ ಮನೆ')
  await expect(ravi.page.locator('[data-testid="see-translation"][data-kind="story"]')).toBeAttached()
})

test('R29 stories and circles are easy to use', async ({ people }) => {
  const [asha, ravi] = people
  await groupOf(people)
  await tell(ravi.page, 'Mine')
  await asha.page.goto('/stories')
  await expect(asha.page.getByTestId('stories.card')).toBeVisible()
  await accessible(asha.page)
  await tell(asha.page, 'Also mine')
  await asha.page.reload()
  await expect(asha.page.getByTestId('stories.love')).toBeVisible()
  await accessible(asha.page)
  await asha.page.getByTestId('stories.circles').click()
  await expect(asha.page.getByTestId('stories.circle-row')).toBeVisible()
  await accessible(asha.page)
})
