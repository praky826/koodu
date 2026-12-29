/**
 * Tools the browser tests share, on top of the foundation's fixtures.ts. They use the
 * HTTP API, the tables of CONTRACTS 3 and `data-testid`s; each spec lists its ids at the top.
 *
 * One server and one clock serve every spec, so `test` here starts each test at 12:30 on
 * a Wednesday to come (India): no 4 pm camera, no Saturday, whatever the real time is.
 */
import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { createECDH, randomBytes, randomUUID } from 'node:crypto'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { crc32, deflateSync } from 'node:zlib'
import { expect, origin, send, test as base, type Person } from './fixtures'

export { expect }

const DAY = 86400000
const INDIA = 5.5 * 3600000

/** at(0, '12:30') is that time in India on the tests' Wednesday; at(3, ...) is the Saturday. */
export function at(day: number, time: string): Date {
  const india = new Date(Date.now() + INDIA)
  const midnight = Date.UTC(india.getUTCFullYear(), india.getUTCMonth(), india.getUTCDate()) - INDIA
  const ahead = ((3 - india.getUTCDay() + 6) % 7) + 1 // 1 to 7 days
  const [hours, minutes] = time.split(':').map(Number)
  return new Date(midnight + (ahead + day) * DAY + (hours * 60 + minutes) * 60000)
}

/** Move the server's clock. It keeps running from there, and the scheduler runs once. */
export async function setClock(page: Page, to: Date) {
  const response = await page.request.post('/api/test/clock', {
    data: { now: to.toISOString() },
    headers: { Origin: origin },
  })
  expect(response.status(), 'POST /test/clock').toBe(204)
}

export const test = base.extend<{ noon: void }>({
  noon: [
    async ({ request }, use) => {
      const set = (now: Date) =>
        request.post('/api/test/clock', { data: { now: now.toISOString() }, headers: { Origin: origin } })
      await set(at(0, '12:30'))
      await use()
      await set(new Date())
    },
    { auto: true },
  ],
})

export const get = async (page: Page, path: string) => {
  const response = await page.request.get(`/api${path}`)
  expect(response.ok(), `get ${path} -> ${response.status()}`).toBeTruthy()
  return response.json()
}

// --- database: for rows no API makes ----------------------------------------------------

function withDb<T>(use: (db: DatabaseSync) => T): T {
  const db = new DatabaseSync(join(process.env.KOODU_DATA!, 'koodu.db'))
  db.exec('PRAGMA busy_timeout = 5000')
  try {
    return use(db)
  } finally {
    db.close()
  }
}

export const rows = (sql: string, ...args: (string | number | null)[]) =>
  withDb((db) => db.prepare(sql).all(...args) as Record<string, any>[])

export const run = (sql: string, ...args: (string | number | null)[]) =>
  withDb((db) => void db.prepare(sql).run(...args))

export function seed(table: string, row: Record<string, string | number | null>) {
  const names = Object.keys(row)
  run(`INSERT INTO ${table} (${names}) VALUES (${names.map(() => '?')})`, ...Object.values(row))
}

// --- people and photos ------------------------------------------------------------------

export type Group = { id: string; name: string }

/** A group of the first person's that the others have joined. */
export async function groupOf(people: Person[], name = 'Family', type = 'family'): Promise<Group> {
  const [owner, ...others] = people
  const group = await send(owner.page, 'post', '/groups', { name, type })
  for (const other of others) {
    const { url } = await send(owner.page, 'post', `/groups/${group.id}/invites`)
    await send(other.page, 'post', `/invites/${url.split('/').pop()}/accept`)
  }
  return group
}

/** A 64 x 64 PNG in one colour, made here so no photo is kept in the repository. */
export function drawing(red = 200, green = 120, blue = 60): Buffer {
  const chunk = (name: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(name), data])
    const [length, sum] = [Buffer.alloc(4), Buffer.alloc(4)]
    length.writeUInt32BE(data.length)
    sum.writeUInt32BE(crc32(body))
    return Buffer.concat([length, body, sum])
  }
  const size = 64
  const header = Buffer.alloc(13)
  header.writeUInt32BE(size, 0)
  header.writeUInt32BE(size, 4)
  header.set([8, 2], 8) // 8 bits, RGB
  const line = Buffer.from([0, ...Array(size).fill([red, green, blue]).flat()])
  const pixels = deflateSync(Buffer.concat(Array(size).fill(line)))
  const start = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
  return Buffer.concat([start, chunk('IHDR', header), chunk('IDAT', pixels), chunk('IEND', Buffer.alloc(0))])
}

/** Send a photo as the camera would, and wait until Undo is over. */
export async function sendPhoto(
  page: Page,
  photo: { kind?: 'instant' | 'snap'; group?: Group; caption?: string; noReuse?: boolean } = {},
): Promise<string> {
  const response = await page.request.post('/api/photos', {
    headers: { Origin: origin },
    multipart: {
      client_id: randomUUID(),
      kind: photo.kind ?? 'instant',
      no_reuse: String(photo.noReuse ?? false),
      ...(photo.group && { group_id: photo.group.id }),
      ...(photo.caption && { caption: photo.caption }),
      file: { name: 'shot.png', mimeType: 'image/png', buffer: drawing() },
    },
  })
  expect(response.ok(), `POST /photos -> ${response.status()}`).toBeTruthy()
  const { id } = await response.json()
  await page.waitForTimeout(6000)
  return id
}

export const openPhoto = (page: Page, id: string) => send(page, 'post', `/photos/${id}/open`)

/** From the camera: take the photo, write a few words, choose how long it stays and who sees
 *  it, and share it. `snap` is a Peek (opens once), `moment` a Scene (stays). */
export async function share(page: Page, { kind = 'snap', caption, groups = [] }: { kind?: 'snap' | 'moment'; caption?: string; groups?: string[] } = {}) {
  await page.getByTestId('photos.shutter').click()
  await tellWho(page, { kind, caption, groups })
  await page.getByTestId('moments.share').click()
}

/** From the photo just taken to the last button before it is shared. */
export async function tellWho(page: Page, { kind = 'snap', caption, groups = [] }: { kind?: 'snap' | 'moment'; caption?: string; groups?: string[] } = {}) {
  await expect(page.locator('.moments-preview')).toBeVisible()
  if (caption) await page.locator('main input[type=text]').fill(caption)
  await page.locator('.ft button').click()
  await page.getByTestId(`moments.kind-${kind}`).click()
  for (const name of groups) {
    const group = page.getByTestId('photos.pick-group').filter({ hasText: name })
    if ((await group.getAttribute('aria-pressed')) !== 'true') await group.click()
  }
}

/** The old camera's press and hold. Only integration.spec.ts still uses these, until it is
 * rewritten for the new camera with `share`. */
async function press(page: Page, ms: number) {
  const button = page.getByTestId('photos.shutter')
  await expect(button).toBeVisible()
  await expect(button).toBeEnabled()
  const box = (await button.boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.waitForTimeout(ms)
  await page.mouse.up()
}
export const tap = (page: Page) => press(page, 80)
export const hold = (page: Page) => press(page, 900)

// --- a push service on this machine -----------------------------------------------------

/** Collects what the server would send to a browser. `hits` holds the TTL of each push. */
export async function pushTarget() {
  const hits: number[] = []
  const server = createServer((request, response) => {
    request.resume()
    request.on('end', () => {
      hits.push(Number(request.headers.ttl))
      response.writeHead(201).end()
    })
  })
  await new Promise<void>((ready) => server.listen(0, '127.0.0.1', ready))
  const key = createECDH('prime256v1')
  const subscription = {
    endpoint: `http://127.0.0.1:${(server.address() as AddressInfo).port}/push/${randomUUID()}`,
    expirationTime: null,
    keys: { p256dh: key.generateKeys('base64url'), auth: randomBytes(16).toString('base64url') },
  }
  return {
    hits,
    subscribe: (page: Page) => send(page, 'post', '/push/subscription', subscription),
    close: () => new Promise((done) => server.close(done)),
  }
}

// --- R29 --------------------------------------------------------------------------------

const settle = (page: Page) =>
  page.evaluate(() => Promise.allSettled(document.getAnimations().map((a) => {
    if (a.effect?.getComputedTiming().iterations !== Infinity) a.finish()
  })))

/** All of R29: `sized` and `readable`. */
export async function accessible(page: Page, screen = '') {
  await sized(page, screen)
  await readable(page)
}

/** Everything to tap is 56 px or more and text 18 px or more. It goes on after a failure, so
 *  that one run lists every screen and the other rules are still checked. */
export async function sized(page: Page, screen = '') {
  await settle(page)
  const small = await page.evaluate(() => {
    const out: string[] = []
    const shown = (el: Element) => el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && el.getClientRects().length > 0
    const name = (el: Element) => el.outerHTML.slice(0, 90)
    for (const el of document.querySelectorAll('button, a[href], select, textarea, input:not([type=checkbox]):not([type=radio]):not([type=file])')) {
      const box = el.getBoundingClientRect()
      if (shown(el) && (box.height < 55.5 || box.width < 55.5)) out.push(`target ${name(el)}`)
    }
    for (const el of document.querySelectorAll('input[type=checkbox], input[type=radio]')) {
      const box = (el.closest('label') ?? el).getBoundingClientRect()
      if (shown(el) && box.height < 55.5) out.push(`target ${name(el)}`)
    }
    for (const el of document.querySelectorAll('body *')) {
      const text = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim())
      if (text && !el.closest('svg') && shown(el) && parseFloat(getComputedStyle(el).fontSize) < 18) out.push(`text ${name(el)}`)
    }
    return out
  })
  expect.soft(small, screen).toEqual([])
}

/** Contrast and labels pass, and nothing scrolls sideways at 200% text. */
export async function readable(page: Page) {
  await settle(page)
  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()
  expect(axe.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' ')}`)).toEqual([])
  await noOverflow(page)
}

export async function noOverflow(page: Page) {
  await page.evaluate(() => (document.documentElement.style.fontSize = '200%'))
  const over = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(await over()).toBeLessThanOrEqual(0)
  await page.evaluate(() => (document.documentElement.style.fontSize = ''))
}
