/**
 * Shared browser fixtures (CONTRACTS 11).
 *
 *   import { expect, test, signUp } from './fixtures'
 *   test('...', async ({ people }) => { const [amma, appa] = people ... })
 *
 * `people` is two signed-in browsers that have already chosen English and finished
 * setup, so only setup.spec.ts meets those screens. `newPerson()` makes more.
 */
import { expect, test as base, type APIResponse, type Browser, type BrowserContext, type Page } from '@playwright/test'

export { expect }

export const PIN = '482913'
export const origin = process.env.KOODU_ORIGIN!

export type Person = { context: BrowserContext; page: Page; id: string; handle: string }

export const newHandle = (prefix = 'p') =>
  `${prefix}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`.slice(0, 20)

/** A changing API call as that browser (the server requires our Origin). */
export async function send(page: Page, method: 'post' | 'patch' | 'put' | 'delete', path: string, data?: unknown) {
  const response: APIResponse = await page.request[method](`/api${path}`, {
    data: data as object,
    headers: { Origin: origin },
  })
  expect(response.ok(), `${method} ${path} -> ${response.status()}`).toBeTruthy()
  return response.status() === 204 ? undefined : response.json()
}

/** A separate browser with its own cookies. */
export async function newBrowser(browser: Browser): Promise<{ context: BrowserContext; page: Page }> {
  const context = await browser.newContext()
  await context.addInitScript(() => {
    if (!localStorage.getItem('koodu_lang')) localStorage.setItem('koodu_lang', 'en')
    localStorage.setItem('koodu_tour_seen', '1') // foundation.spec.ts meets the first-visit cards
  })
  return { context, page: await context.newPage() }
}

/** Sign up through the API and mark setup as done. */
export async function signUp(browser: Browser, name = ''): Promise<Person> {
  const { context, page } = await newBrowser(browser)
  const handle = newHandle()
  const me = await send(page, 'post', '/auth/signup', { handle, pin: PIN, adult: true })
  await send(page, 'patch', '/me', { setup_done: true, name: name || handle })
  return { context, page, id: me.id, handle }
}

export const test = base.extend<{
  newPerson: (name?: string) => Promise<Person>
  people: [Person, Person]
}>({
  newPerson: async ({ browser }, use) => {
    const made: Person[] = []
    await use(async (name) => {
      const person = await signUp(browser, name)
      made.push(person)
      return person
    })
    await Promise.all(made.map((person) => person.context.close()))
  },
  people: async ({ newPerson }, use) => {
    await use([await newPerson('Asha'), await newPerson('Ravi')])
  },
})
