/**
 * The 15 acceptance tasks, done by a script with real taps on a 390 x 844 screen.
 *   ./dev.sh, then: node tools/journeys/run.cjs [http://localhost:8000]
 * It says whether each task CAN be finished, in how many taps, and how long the app takes.
 * It says nothing about whether a person would find the way: that needs people.
 */
const { chromium } = require('playwright')
const root = process.argv[2] ?? 'http://localhost:8000'
const id = (name) => `[data-testid="${name}"]`

;(async () => {
  const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] })
  const rows = []
  const faults = []
  const open = async (more = {}) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, permissions: ['microphone', 'camera'], ...more })
    const page = await context.newPage()
    page.setDefaultTimeout(8000)
    page.on('pageerror', (e) => faults.push(e.message))
    page.on('response', (r) => r.status() >= 400 && !r.url().endsWith('/api/me') && faults.push(`${r.status()} ${r.url().replace(root, '')}`))
    return page
  }
  let taps = 0
  const tap = async (where) => { await where.first().click(); taps += 1 }
  const see = (where) => where.first().waitFor({ state: 'visible' })
  const task = async (name, page, run, home = true) => {
    if (home) await page.goto(root)
    if (home) await page.locator('main, .ph').first().waitFor()
    taps = 0
    const start = Date.now()
    let done = true
    let note = ''
    try { await run(page) } catch (e) { done = false; note = e.message.split('\n')[0].slice(0, 90) }
    rows.push({ task: name, done, taps, seconds: +((Date.now() - start) / 1000).toFixed(1), note })
  }
  const text = (page, words) => page.getByText(words, { exact: false })

  const fresh = await open()
  await task('1 See what Koodu is', fresh, async (p) => { await see(text(p, 'Call home more often.')); await see(p.locator(id('welcome.start'))) })
  await task('2 Create an account and a courtyard', fresh, async (p) => {
    await tap(p.locator(id('welcome.start')))
    await tap(p.locator('button', { hasText: 'English' }))
    await p.locator('input[name=handle]').fill('j' + Date.now().toString(36))
    await p.locator('input[name=pin]').fill('482913')
    await tap(p.locator('input[name=adult]'))
    await tap(p.locator('button[type=submit]'))
    await p.locator('main input:not([type=file])').first().fill('Arjun')
    await tap(p.locator('main .b1'))
    await tap(p.locator(id('home.create')))
    await tap(p.locator(id('new.college')))
    await tap(p.locator('button.chip', { hasText: 'Room 204' }))
    await tap(p.locator(id('new.make')))
    await tap(p.locator(id('plant.confirm')))
    // The address is behind "Copy the link"; the way to send it must be in view.
    await p.waitForFunction((q) => document.querySelector(q)?.value, id('core.invite-url'))
    await see(p.locator(id('invite.done')))
  })
  const link = await fresh.locator(id('core.invite-url')).inputValue().catch(() => '')
  await task('2b Leave the invite page, and add a grandparent to ring', fresh, async (p) => {
    await tap(p.locator(id('invite.done')))
    await tap(text(p, 'A grandparent, on their own phone'))
    await p.locator(id('elder.name')).fill('Ammamma'); await p.locator(id('elder.phone')).fill('+91 55500 000' + String(Date.now()).slice(-2))
    await p.locator(id('elder.lang')).selectOption('ml'); await tap(p.locator(id('elder.asked'))); await tap(p.locator(id('elder.save')))
    await tap(p.locator(id('elder.ring'))); await see(p.locator(id('calls.ask'))); await see(p.locator(id('calls.dial')))
  }, false)
  await task('2b2 Do today\'s quest', fresh, async (p) => {
    await p.goto(root); await tap(p.locator(id('home.waiting'))); await tap(p.locator(id('quest.done')))
    await tap(p.locator(id('quest.home'))); await see(text(p, 'first contribution'))
  }, false)
  const guest = await open()
  await task('2c Join from a link, as someone new, in Tamil', guest, async (p) => {
    await p.goto(link)
    await tap(text(p, 'Join Room 204'))
    await tap(p.locator('button', { hasText: 'தமிழ்' }))
    await p.locator('input[name=handle]').fill('l' + Date.now().toString(36))
    await p.locator('input[name=pin]').fill('482913')
    await tap(p.locator('input[name=adult]')); await tap(p.locator('button[type=submit]'))
    await p.locator('main input:not([type=file])').first().fill('Lakshmi')
    await tap(p.locator('main .b1'))
    await see(text(p, 'Room 204'))
  }, false)

  const meera = await open()
  await meera.goto(root)
  await meera.getByText('Try the demo').click()
  await meera.locator('button', { hasText: 'English' }).first().click()
  await meera.locator(id('core.group')).first().waitFor()
  await meera.evaluate(() => { localStorage.setItem('koodu_tour_seen', '1') })
  const yard = (p, name) => p.locator(id('core.group'), { hasText: name })
  // The way to the quest: on its own card, or under the photos that are waiting.
  const quest = (p) => p.locator(id('today.quest')).or(p.locator(id('quest.card')).getByText(/Let's do it|See the steps/))
  await task('3 Find what plant the courtyard has', meera, async (p) => { await tap(yard(p, 'VIT Room 204')); await see(p.locator(id('plant.ring'))) })
  await task('4 Find who is in it', meera, async (p) => { await tap(yard(p, 'Namma Veedu')); await tap(p.locator(id('courtyard.settings'))); await see(text(p, 'Amma Revathi')) })
  await task('5 Share a photo as a moment', meera, async (p) => {
    await tap(yard(p, 'Namma Veedu')); await tap(p.locator(id('courtyard.moment')))
    await tap(p.locator(id('photos.shutter'))); await tap(p.locator(id('moments.share'))); await see(p.locator(id('moments.done')))
  })
  await task('6 Record a spoken memory, kept to yourself', meera, async (p) => {
    await tap(p.locator(id('dock.memories'))); await tap(p.locator(id('memories.new'))); await tap(text(p, 'Namma Veedu'))
    await tap(p.getByRole('button', { name: 'Record your story' })); await p.waitForTimeout(1500)
    await tap(p.getByRole('button', { name: 'Stop recording' })); await tap(p.locator(id('memories.next'))); await tap(p.getByText('Only you', { exact: true })); await tap(p.locator(id('memories.save')))
    await p.waitForURL(/\/memories\/(?!new)/)
  })
  await task('7 Find a memory by a word in it', meera, async (p) => {
    await tap(p.locator(id('dock.memories'))); await tap(p.locator(id('memories.find'))); await p.locator(id('memories.words')).fill('scooter')
    await tap(p.locator(id('memories.go'))); await tap(p.locator(id('memories.card'))); await see(text(p, 'scooter'))
  })
  await task('8 Read what today\'s quest asks', meera, async (p) => { await tap(yard(p, 'Sunday Cousins')); await tap(quest(p)); await p.waitForURL(/quest/); await see(p.locator('ol li')) })
  await task('9 Finish a quest', meera, async (p) => {
    await tap(yard(p, 'VIT Room 204')); await tap(quest(p)); await tap(p.locator(id('quest.done')))
    await see(text(p, 'quest'))
  })
  await task('10 Open Around the courtyard', meera, async (p) => { await tap(yard(p, 'VIT Room 204')); await tap(p.locator(id('courtyard.journal'))); await see(p.locator(id('journal'))) })
  await task('10b Ring the grandparent who asked, and say you talked', meera, async (p) => { await tap(p.locator(id('calls.would-like'))); await see(text(p, 'Something to tell them')); await tap(p.locator(id('calls.dial'))); await see(p.locator(id('calls.after'))); await tap(p.locator(id('calls.talked'))); await see(text(p, 'Your plant grew')) })
  await task('10c Hear what the grandparent hears', meera, async (p) => { await tap(yard(p, 'Namma Veedu')); await tap(p.locator(id('courtyard.settings'))); await tap(p.locator(id('elder.tile'))); await tap(p.locator(id('elder.play'))); await tap(p.locator(id('elder.answer'))); await see(p.locator(id('elder.subtitle'))) })
  await task('11 Begin a group call', meera, async (p) => { await tap(yard(p, 'Namma Veedu')); await tap(p.getByText('Call the group', { exact: true })); await see(p.locator(id('calls.screen')).or(p.locator(id('calls.person'))).or(p.locator('dialog'))) })
  await task('12 Find the weekly wraps', meera, async (p) => { await tap(p.locator(id('dock.memories'))); await tap(p.locator(id('memories.kind-wraps'))); await see(p.locator(id('wraps'))) })
  await task('13 Change to another courtyard from inside one', meera, async (p) => { await tap(yard(p, 'Namma Veedu')); await tap(p.locator(id('courtyard.switch'))); await tap(p.locator('dialog').getByText('Sunday Cousins')); await see(p.locator(id('plant.ring'))) })
  await task('14 Change the language to Tamil', meera, async (p) => { await tap(p.locator(id('dock.you'))); await tap(p.getByText('Language', { exact: true })); await tap(p.locator(id('setup.lang-ta')).or(p.locator('button', { hasText: 'தமிழ்' }))); await see(text(p, 'மொழி').or(text(p, 'நீங்கள்'))) })
  await task('15 Get back to Home', meera, async (p) => { await p.goto(`${root}/memories`); taps = 0; await tap(p.locator(id('dock.home'))); await see(p.locator(id('core.group'))) }, false)

  console.log('| Task | Finished | Taps | App time |\n| --- | --- | --- | --- |')
  for (const r of rows) console.log(`| ${r.task} | ${r.done ? 'yes' : `NO: ${r.note}`} | ${r.taps} | ${r.seconds} s |`)
  console.log(`\n${rows.filter((r) => r.done).length} of ${rows.length} finished. Page errors: ${faults.length ? [...new Set(faults)].join('; ') : 'none'}.`)
  await browser.close()
  process.exit(rows.every((r) => r.done) && !faults.length ? 0 : 1)
})()
