/**
 * T3 in the browser. A photo that opens once is a Peek ("snap"), one that stays is a Scene
 * ("moment"); nothing leaves the phone before "Share". data-testids:
 *   dock.moments, moments.take   the way to the camera from every place with the tabs
 *   photos.camera       the camera screen;  photos.shutter  takes the photo
 *   photos.picker       the file input behind "Choose a photo"
 *   moments.kind-snap, moments.kind-moment   how long it stays
 *   photos.pick-group   one per courtyard, with aria-pressed;  moments.share  sends it
 *   photos.pile         on /moments, one per courtyard with unopened peeks, absent at 0
 *   photos.snap         one row of the Peeks screen, /g/:id/snaps
 *   photos.viewer       an open photo, with photos.laugh, photos.heart (aria-pressed) and
 *                       photos.next
 *   photos.sent         a row for your own peek
 *   photos.elder-note   a row with the grandparent's words
 *   photos.undo         "Undo", after sending again
 */
import { send } from './fixtures'
import { accessible, at, drawing, expect, get, groupOf, openPhoto, rows, seed, sendPhoto, setClock, share, tellWho, test } from './helpers'

test('R5 the camera is near every screen except the weekly question', async ({ people }) => {
  const [{ page }] = people
  const group = await groupOf(people)
  for (const path of ['/', `/g/${group.id}`, '/memories', '/settings']) {
    await page.goto(path)
    await page.getByTestId('dock.moments').click()
    await page.getByTestId('moments.take').click()
    await expect(page.getByTestId('photos.camera'), path).toBeVisible()
  }
  await page.goto(`/g/${group.id}`)
  await page.getByTestId('courtyard.moment').click()
  await expect(page.getByTestId('photos.camera')).toBeVisible()
  await page.goto('/stories')
  await expect(page.getByTestId('stories.question')).toBeVisible()
  for (const id of ['dock.moments', 'photos.camera']) await expect(page.getByTestId(id)).toHaveCount(0)
})

test('R5 R6 R8 a photo arrives in silence: only the count changes, and the sender cannot open it', async ({ people }) => {
  const [asha, ravi] = people
  await groupOf(people)
  await ravi.page.goto('/moments')
  await expect(ravi.page.getByTestId('moments.throwback')).toBeVisible()
  await expect(ravi.page.getByTestId('photos.pile')).toHaveCount(0)
  // Anything announced on Ravi's screen from here on is kept.
  await ravi.page.evaluate(() => {
    const said: string[] = ((window as any).said = [])
    new MutationObserver(() => {
      for (const el of document.querySelectorAll('[role=status], [role=alert], dialog[open]'))
        if (el.textContent!.trim()) said.push(el.textContent!)
    }).observe(document.body, { subtree: true, childList: true, characterData: true })
  })

  await asha.page.goto('/moments/new')
  await share(asha.page, { caption: 'Chai time' })
  await expect(ravi.page.getByTestId('photos.pile')).toContainText('1 new peek', { timeout: 25000 })
  await sendPhoto(asha.page) // an instant, to all the sender's groups
  await expect(ravi.page.getByTestId('photos.pile')).toContainText('2 new peeks', { timeout: 25000 })
  expect(await ravi.page.evaluate(() => (window as any).said)).toEqual([])
  expect(rows('SELECT kind, caption FROM photo WHERE owner_id = ? ORDER BY created_at', asha.id)).toEqual([
    { kind: 'snap', caption: 'Chai time' },
    { kind: 'instant', caption: null },
  ])
  await asha.page.goto('/moments')
  await expect(asha.page.getByTestId('moments.throwback')).toBeVisible()
  await asha.page.waitForTimeout(1500)
  await expect(asha.page.getByTestId('photos.pile')).toHaveCount(0)
})

test('R5 nothing leaves the phone before Share, and a photo can be taken back within five seconds', async ({ people }) => {
  const [asha, ravi] = people
  await groupOf(people)
  const { page } = asha
  await page.goto('/moments/new')
  await expect(page.getByText('Nothing is shared until you say so.')).toBeVisible()
  await page.getByTestId('photos.shutter').click()
  await tellWho(page)
  await page.goto('/')
  await expect(page.getByTestId('core.group')).toBeVisible()
  expect(rows('SELECT id FROM photo WHERE owner_id = ?', asha.id)).toEqual([])

  await page.goto('/moments/new')
  await share(page)
  await expect.poll(() => rows('SELECT id FROM photo WHERE owner_id = ?', asha.id).length).toBe(1)
  await send(page, 'delete', `/photos/${rows('SELECT id FROM photo WHERE owner_id = ?', asha.id)[0].id}`)
  await expect.poll(() => rows('SELECT id FROM photo WHERE owner_id = ?', asha.id).length).toBe(0)
  await page.waitForTimeout(6000)
  expect((await get(ravi.page, '/photos/pile')).length).toBe(0)
})

test('R7 a peek goes to the open group only', async ({ people }) => {
  const [asha, ravi] = people
  const family = await groupOf(people, 'Family')
  const friends = await groupOf(people, 'Friends', 'friends')
  await asha.page.goto(`/g/${family.id}`)
  await asha.page.getByTestId('courtyard.moment').click()
  await share(asha.page) // the courtyard they came from is chosen for them
  await expect(asha.page).toHaveURL(new RegExp(`/g/${family.id}$`))
  await asha.page.waitForTimeout(6000)
  await ravi.page.goto(`/g/${family.id}/snaps`)
  await expect(ravi.page.getByTestId('photos.snap')).toContainText('Asha sent a peek')
  await ravi.page.goto(`/g/${friends.id}/snaps`)
  await expect(ravi.page.getByText('No peeks yet')).toBeVisible()
  await expect(ravi.page.getByTestId('photos.snap')).toHaveCount(0)
  // Your own row shows totals and opens nothing.
  await asha.page.goto(`/g/${family.id}/snaps`)
  await expect(asha.page.getByTestId('photos.sent')).toBeVisible()
  await asha.page.getByTestId('photos.sent').click()
  await expect(asha.page.getByTestId('photos.viewer')).toHaveCount(0)
})

test('R7 without an open group, and at 4 pm, a peek asks for the group and goes to one', async ({ people }) => {
  const [{ page, id }] = people
  await groupOf(people, 'Family')
  await groupOf(people, 'Friends', 'friends')
  for (const path of ['/camera', '/camera?ritual=1']) {
    await page.goto(path)
    await page.getByTestId('photos.shutter').click()
    await tellWho(page)
    const group = page.getByTestId('photos.pick-group')
    await expect(group).toHaveCount(2)
    await expect(page.getByTestId('moments.share')).toBeDisabled()
    await group.filter({ hasText: 'Family' }).click()
    await group.filter({ hasText: 'Friends' }).click()
    await expect(group.filter({ hasText: 'Family' })).toHaveAttribute('aria-pressed', 'false')
    await page.getByTestId('moments.share').click()
    await expect(page.getByTestId('moments.share')).toHaveCount(0)
  }
  const sent = () => rows(
    'SELECT g.name FROM photo p JOIN photo_group pg ON pg.photo_id = p.id JOIN grp g ON g.id = pg.group_id WHERE p.owner_id = ? AND p.kind = ?',
    id, 'snap',
  )
  await expect.poll(sent).toEqual([{ name: 'Friends' }, { name: 'Friends' }])
})

test('R8 R9 R24 open the pile once, laugh, heart, move on: gone; a reply reaches only the sender', async ({ people }) => {
  const [asha, ravi] = people
  const group = await groupOf(people)
  await send(asha.page, 'patch', '/me', { lang: 'kn' })
  const first = await sendPhoto(asha.page, { caption: 'ಬಿಸಿ ದೋಸೆ' })
  await sendPhoto(asha.page, { caption: 'Two' })
  const { page } = ravi
  await page.goto('/moments')
  await expect(page.getByTestId('photos.pile')).toContainText('2')
  await page.getByTestId('photos.pile').click()
  const viewer = page.getByTestId('photos.viewer')
  await expect(viewer).toContainText('Asha')
  await expect(viewer).toContainText('ಬಿಸಿ ದೋಸೆ') // the oldest first
  await expect(viewer.locator('img')).toBeVisible()
  await expect.poll(() => viewer.locator('img').evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(0)
  const translation = page.locator(`[data-testid="see-translation"][data-kind="photo"][data-id="${first}"]`)
  await expect(translation).toBeAttached()
  await page.getByTestId('photos.laugh').click()
  await expect(page.getByTestId('photos.laugh')).toHaveAttribute('aria-pressed', 'true')
  await page.getByTestId('photos.heart').click()
  await expect(page.getByTestId('photos.heart')).toHaveAttribute('aria-pressed', 'true')
  // An open photo has no box for a reply any more; the ones sent from older copies still arrive.
  await send(page, 'post', `/photos/${first}/reply`, { text: 'Save me some' })
  await expect.poll(async () => (await get(asha.page, '/sync')).inbox).toBe(1)
  await page.getByTestId('photos.next').click()
  await expect(viewer).toContainText('Two')
  await page.getByTestId('photos.next').click()
  await expect(viewer).toHaveCount(0)
  await expect(page.getByTestId('photos.pile')).toHaveCount(0)
  const again = await page.request.get(`/api/photos/${first}/image`)
  expect(again.ok()).toBeFalsy()

  // Only the sender sees the reply, as a count and then as text.
  await send(asha.page, 'patch', '/me', { lang: 'en' })
  await asha.page.goto(`/g/${group.id}/snaps`)
  await expect(asha.page.getByText('Save me some')).toBeVisible()
  await expect(asha.page.locator('[data-testid="see-translation"][data-kind="reply"]')).toBeAttached()
  await expect.poll(async () => (await get(asha.page, '/sync')).inbox).toBe(0)
})

test('R8 a reload within two minutes still shows the photo', async ({ people }) => {
  const [asha, ravi] = people
  const group = await groupOf(people)
  await sendPhoto(asha.page, { kind: 'snap', group, caption: 'Look' })
  await ravi.page.goto(`/g/${group.id}/snaps`)
  await ravi.page.getByTestId('photos.snap').click()
  await expect(ravi.page.getByTestId('photos.viewer')).toContainText('Look')
  await ravi.page.reload()
  // Either it is open again at once, or its row opens it again.
  const viewer = ravi.page.getByTestId('photos.viewer')
  await expect(viewer.or(ravi.page.getByTestId('photos.snap')).first()).toBeVisible()
  if (!(await viewer.isVisible())) await ravi.page.getByTestId('photos.snap').click()
  await expect(viewer).toContainText('Look')
  await ravi.page.getByTestId('photos.next').click()
  await ravi.page.goto(`/g/${group.id}/snaps`)
  await expect(ravi.page.getByRole('heading').first()).toBeVisible()
  await expect(ravi.page.getByTestId('photos.snap')).toHaveCount(0)
})

test('R20 R24 the grandparent’s words are in Snaps, with whose phone it was', async ({ people }) => {
  const [{ page }, ravi] = people
  const group = await groupOf(people)
  seed('elder', { id: `e-${group.id}`, group_id: group.id, name: 'Ajji', consent: 'yes' })
  seed('elder_note', {
    id: `n-${group.id}`, group_id: group.id, elder_id: `e-${group.id}`, text: 'ಊಟ ಮಾಡಿ', lang: 'kn',
    via_user: ravi.id, created_at: at(0, '12:00').toISOString(),
  })
  await page.goto(`/g/${group.id}/snaps`)
  const note = page.getByTestId('photos.elder-note')
  await expect(note).toContainText('Ajji, from the call')
  await expect(note).toContainText('ಊಟ ಮಾಡಿ')
  await expect(note).toContainText('Ravi')
  await expect(note.locator('[data-testid="see-translation"][data-kind="elder"]')).toBeAttached()
})

test('R9 the sender sees totals, never names', async ({ newPerson }) => {
  const [asha, ravi, divya] = [await newPerson('Asha'), await newPerson('Ravi'), await newPerson('Divya')]
  const group = await groupOf([asha, ravi, divya])
  const photo = await sendPhoto(asha.page, { kind: 'snap', group })
  for (const { page } of [ravi, divya]) {
    await openPhoto(page, photo)
    await send(page, 'put', `/photos/${photo}/reactions`, { laugh: true, heart: page === ravi.page })
  }
  await asha.page.goto(`/g/${group.id}/snaps`)
  const mine = asha.page.getByTestId('photos.sent')
  await expect(mine).toContainText('2')
  await expect(mine).toContainText('1')
  await expect(mine).not.toContainText(/Ravi|Divya/)
})

test('R10 it says that a peek opens once, and one switch keeps photos out of the wrap', async ({ people }) => {
  const [{ page, id }] = people
  await groupOf(people)
  await page.goto('/moments/new')
  await page.getByTestId('photos.shutter').click()
  await tellWho(page)
  await expect(page.getByTestId('moments.kind-snap')).toContainText('Opens once')
  await page.getByTestId('moments.share').click()
  const kept = () => rows('SELECT no_reuse FROM photo WHERE owner_id = ? ORDER BY created_at', id)
  await expect.poll(kept).toEqual([{ no_reuse: 0 }])
  await page.goto('/settings')
  const heading = page.getByRole('heading', { name: "Let my photos come back in Saturday's wrap" })
  await heading.locator('xpath=following-sibling::*[1]').getByRole('button', { name: 'Off' }).click()
  await page.goto('/moments/new')
  await share(page)
  await expect.poll(kept).toEqual([{ no_reuse: 0 }, { no_reuse: 1 }])
})

test('R5 without a camera there is a picker', async ({ people }) => {
  const [{ page, id }] = people
  await groupOf(people)
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('no', 'NotFoundError'))
  })
  await page.goto('/camera')
  await expect(page.getByText('Choose a photo', { exact: true })).toBeVisible()
  await page.getByTestId('photos.picker').setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: drawing() })
  await tellWho(page)
  await page.getByTestId('moments.share').click()
  await expect.poll(() => rows('SELECT kind FROM photo WHERE owner_id = ?', id)).toEqual([{ kind: 'snap' }])
})

test('R5 on a weak network it can be sent again and never doubles', async ({ people }) => {
  const [{ page, id }] = people
  await groupOf(people)
  await page.addInitScript(() => {
    // The photo arrives, but the answer is lost.
    const real = window.fetch.bind(window)
    ;(window as any).down = true
    window.fetch = async (input, init) => {
      const url = String(input instanceof Request ? input.url : input)
      const lost = /\/api\/photos$/.test(url) && (window as any).down
      const response = await real(input, init)
      if (lost) throw new TypeError('Failed to fetch')
      return response
    }
  })
  await page.goto('/camera')
  await share(page)
  const again = page.getByRole('button', { name: 'Try again' })
  await expect(again).toBeVisible({ timeout: 40000 })
  await page.evaluate(() => ((window as any).down = false))
  await again.click()
  await expect(page.getByTestId('photos.undo').or(page.getByText('Sent', { exact: true })).first()).toBeVisible()
  expect(rows('SELECT id FROM photo WHERE owner_id = ?', id)).toHaveLength(1)
})

test('R6 an unopened instant is gone after a day', async ({ people }) => {
  const [asha, ravi] = people
  await groupOf(people)
  await sendPhoto(asha.page)
  await ravi.page.goto('/moments')
  await expect(ravi.page.getByTestId('photos.pile')).toContainText('1')
  await setClock(ravi.page, at(1, '12:45'))
  await ravi.page.reload()
  await expect(ravi.page.getByTestId('moments.throwback')).toBeVisible()
  await ravi.page.waitForTimeout(1500)
  await expect(ravi.page.getByTestId('photos.pile')).toHaveCount(0)
})

test('R29 the camera, an open photo, snaps and replies are easy to use', async ({ people }) => {
  const [asha, ravi] = people
  const group = await groupOf(people)
  await sendPhoto(asha.page, { kind: 'snap', group, caption: 'A caption that is a little longer than most' })
  const { page } = ravi
  await page.goto('/camera')
  await expect(page.getByTestId('photos.shutter')).toBeVisible()
  await accessible(page, 'the camera')
  await page.getByTestId('photos.shutter').click()
  await expect(page.locator('.moments-preview')).toBeVisible()
  await accessible(page, 'a few words')
  await page.locator('.ft button').click()
  await expect(page.getByTestId('moments.share')).toBeVisible()
  await accessible(page, 'who sees it')
  await page.goto(`/g/${group.id}/snaps`)
  await expect(page.getByTestId('photos.snap')).toBeVisible()
  await accessible(page, 'peeks')
  await page.getByTestId('photos.snap').click()
  await expect(page.getByTestId('photos.viewer').locator('img')).toBeVisible()
  await accessible(page, 'an open photo')
})
