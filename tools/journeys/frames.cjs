/**
 * A picture of every screen, as a phone shows it (390 x 844), to look at them side by side.
 *   VOICE_MODE=models ./dev.sh, then: node tools/journeys/frames.cjs OUT [address] [language] [width]
 * NAME.png is what is seen first; NAME.all.png is the whole page when it scrolls. It also
 * writes OUT/faults.txt: errors, small touch targets, small text, and anything too wide.
 */
const { chromium } = require('playwright')
const fs = require('fs')
const [out, root = 'http://localhost:8000', lang = 'English', width = '390'] = process.argv.slice(2)
fs.mkdirSync(out, { recursive: true })
const id = (name) => `[data-testid="${name}"]`
const tallness = +(process.env.HEIGHT ?? 844)
const faults = []
const missed = []

const measure = () => {
  const found = []
  const seen = (e) => { const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1 && getComputedStyle(e).visibility !== 'hidden' }
  const say = (e) => (e.dataset.testid || e.getAttribute('aria-label') || e.textContent || e.tagName).trim().slice(0, 40)
  for (const e of document.querySelectorAll('button, a[href], input:not([type=file]), select, summary')) {
    const r = e.getBoundingClientRect()
    if (seen(e) && !e.closest('.sr') && (r.height < 47.5 || r.width < 47.5) && !(e.type === 'checkbox')) found.push(`small target ${Math.round(r.width)}x${Math.round(r.height)}: ${say(e)}`)
  }
  for (const e of document.querySelectorAll('.ph *')) {
    if (![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) || !seen(e) || e.closest('.sr')) continue
    const size = parseFloat(getComputedStyle(e).fontSize)
    if (size < 14) found.push(`small text ${size}px: ${say(e)}`)
    if (e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).overflowX === 'hidden' && e.clientWidth) found.push(`cut text: ${say(e)}`)
  }
  if (document.documentElement.scrollWidth > innerWidth + 1) found.push('the page is too wide')
  return [...new Set(found)]
}

;(async () => {
  const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'] })
  const open = async () => {
    const context = await browser.newContext({ viewport: { width: +width, height: tallness }, hasTouch: true, isMobile: true, permissions: ['microphone', 'camera'] })
    // SIZE=1 or 2: the app's Larger or Largest text. HEIGHT: a shorter phone.
    if (process.env.SIZE) await context.addInitScript((size) => localStorage.setItem('koodu_big', size), process.env.SIZE)
    const page = await context.newPage()
    page.setDefaultTimeout(6000)
    page.on('pageerror', (e) => faults.push(`error: ${e.message}`))
    page.on('response', (r) => r.status() >= 400 && !r.url().endsWith('/api/me') && faults.push(`${r.status()} ${r.url().replace(root, '')}`))
    return page
  }
  const frame = async (page, name, run) => {
    try {
      await run(page)
      await page.waitForTimeout(900)
      await page.screenshot({ path: `${out}/${name}.png` })
      for (const fault of await page.evaluate(measure)) faults.push(`${name}: ${fault}`)
      const tall = await page.evaluate(() => Math.max(0, ...[...document.querySelectorAll('dialog[open] .panel, dialog[open] .panel-mid, .scr')].map((e) => (e.closest('dialog') || !document.querySelector('dialog[open]') ? e.scrollHeight - e.clientHeight : 0))))
      if (tall > 40) {
        await page.setViewportSize({ width: +width, height: tallness + Math.min(tall + 20, 3200) })
        await page.waitForTimeout(350)
        await page.screenshot({ path: `${out}/${name}.all.png` })
        await page.setViewportSize({ width: +width, height: tallness })
      }
    } catch (e) {
      missed.push(`${name}: ${e.message.split('\n')[0]}`)
      await page.screenshot({ path: `${out}/${name}.missed.png` }).catch(() => {})
    }
  }
  const tap = (p, where) => (typeof where === 'string' ? p.locator(id(where)) : where).first().click()
  const go = (path) => (p) => p.goto(root + path)

  const newcomer = async () => {
    const p = await open()
    await frame(p, '01-welcome', go('/'))
    await frame(p, '02-language', async () => { await tap(p, 'welcome.start') })
    await frame(p, '03-sign-up', async () => { await p.locator('button', { hasText: lang }).first().click() })
    await frame(p, '04-your-name', async () => {
      await p.locator('input[name=handle]').fill('f' + Date.now().toString(36)); await p.locator('input[name=pin]').fill('482913')
      await tap(p, p.locator('input[name=adult]')); await tap(p, p.locator('button[type=submit]')); await p.locator('main input:not([type=file])').first().waitFor()
    })
    await frame(p, '05-home-empty', async () => { await p.locator('main input:not([type=file])').first().fill('Arjun'); await tap(p, p.locator('main .b1')); await p.locator(id('home.create')).waitFor() })
    await frame(p, '06-new-kind', async () => { await tap(p, 'home.create') })
    await frame(p, '07-new-name', async () => { await tap(p, 'new.family'); await p.waitForTimeout(400) })
    await frame(p, '08-new-plant', async () => { await p.locator(id('new.name')).fill('Namma Mane'); await tap(p, 'new.make'); await p.locator(id('plant.confirm')).waitFor() })
    await frame(p, '09-invite', async () => { await tap(p, 'plant.confirm'); await p.locator(id('core.invite-url')).waitFor({ state: 'attached' }); await p.waitForFunction((q) => document.querySelector(q)?.value, id('core.invite-url')) })
    const link = await p.locator(id('core.invite-url')).inputValue().catch(() => '')
    await p.evaluate(() => localStorage.setItem('koodu_tour_seen', '1'))
    await frame(p, '10-courtyard-first', async () => { await tap(p, 'invite.done') })
    await frame(p, '11-add-grandparent', async () => { await go(new URL(p.url()).pathname.split('/').slice(0, 3).join('/') + '/ajji')(p); await p.locator(id('elder.name')).waitFor() })
    await p.context().clearCookies()
    await frame(p, '12-join', async () => { await p.goto(link.replace(/^https?:\/\/[^/]+/, root)) })
    await frame(p, '13-sign-in', async () => { await go('/')(p); await tap(p, 'welcome.signin') })
    await frame(p, '14-privacy', go('/privacy'))
  }
  const demo = async (part) => {
    const p = await open()
    await go('/')(p); await tap(p, 'demo.start'); await p.locator('button', { hasText: lang }).first().click(); await p.locator(id('core.group')).first().waitFor()
    const yards = await p.evaluate(async () => (await fetch('/api/groups')).json())
    const g = `/g/${yards[0].id}`
    const ask = (path) => p.evaluate(async (u) => (await fetch(u)).json(), path)
    if (part === 0) {
      await frame(p, '20-home', go('/'))
      await frame(p, '21-ring-grandparent', async () => { await tap(p, 'calls.would-like') })
      await frame(p, '22-after-ringing', async () => { await tap(p, 'calls.dial'); await p.locator(id('calls.after')).first().scrollIntoViewIfNeeded() })
      await frame(p, '23-ring-relative', async () => { await go('/')(p); await p.locator(id('calls.face')).nth(3).click() })
      await frame(p, '19-courtyard-tour', go(g))
      await p.evaluate(() => localStorage.setItem('koodu_tour_seen', '1'))
      await frame(p, '24-courtyard', go(g))
      await frame(p, '25-switch-courtyard', async () => { await tap(p, 'courtyard.switch') })
      await frame(p, '26-about-courtyard', go(`${g}/about`))
      await frame(p, '27-people', go(`${g}/people`))
      await frame(p, '28-group-call', async () => { await go(g)(p); await tap(p, 'calls.tile').catch(() => tap(p, p.getByText('Call the group', { exact: true }))) })
      await frame(p, '29-chat', go(`${g}/chat`))
      await frame(p, '30-journal', go(`${g}/journal`))
    }
    if (part === 1) {
      await frame(p, '31-photos', go('/moments'))
      await frame(p, '32-photo', go(`/moments${g}`))
      await frame(p, '33-photo-ask', async () => { await tap(p, 'elder.ask') })
      await frame(p, '34-photo-new', async () => { await go(`/moments/new?g=${yards[0].id}`)(p) })
      await frame(p, '35-photo-send', async () => { await tap(p, 'photos.shutter') })
      await frame(p, '36-photo-sent', async () => { await tap(p, 'moments.share'); await p.locator(id('moments.done')).waitFor() })
      await frame(p, '37-stories', go('/memories'))
      await frame(p, '38-story', async () => { await tap(p, 'memories.card') })
      await frame(p, '39-story-tell', go('/memories/tell'))
      await frame(p, '40-story-new', async () => { await go('/memories')(p); await tap(p, 'memories.new') })
      await frame(p, '41-story-write', async () => { await p.getByText('Namma Veedu').first().click() })
      await frame(p, '42-story-find', async () => { await go('/memories')(p); await tap(p, 'memories.find') })
      await frame(p, '43-wraps', go('/wraps'))
      await frame(p, '44-wrapped', go(`/wrapped/${yards[0].id}`))
      await frame(p, '45-wrapped-next', async () => { await tap(p, 'wrapped.next'); await tap(p, 'wrapped.next') })
    }
    if (part === 2) {
      await frame(p, '50-grandparent', go(`${g}/ajji`))
      await frame(p, '51-call-ringing', async () => { await tap(p, 'elder.play'); await p.locator(id('elder.screen')).waitFor() })
      await frame(p, '52-call-listening', async () => { await tap(p, 'elder.answer'); await tap(p, 'elder.type-open'); await p.locator(id('elder.type')).fill('yes'); await p.locator(id('elder.type')).press('Enter'); await p.waitForTimeout(900) })
      await frame(p, '53-plant', go(`${g}/plant`))
      await frame(p, '54-plant-days', async () => { await tap(p, 'plant.how') })
      await frame(p, '55-plant-choose', go(`${g}/choose`))
      await frame(p, '56-quest', go(`/quest/${yards[2].id}`))
      await frame(p, '57-quest-done', async () => { await tap(p, 'quest.done'); await p.waitForTimeout(6500) })
      await frame(p, '58-topics', go('/topics'))
      await frame(p, '59-interests', go('/interests'))
      await frame(p, '60-you', go('/profile'))
      await frame(p, '61-you-edit', async () => { await tap(p, 'you.edit') })
      await frame(p, '62-help', go('/help'))
      await frame(p, '63-invite', go(`${g}/invite`))
      await frame(p, '64-close-people', go('/close'))
      await p.evaluate(() => { for (const box of document.querySelectorAll('.scr')) box.scrollTo(0, 9999) })
    }
  }
  // PARTS=n,0,1,2 for some of them: n is the way in (01-14), 0 home and courtyard, 1 photos and stories, 2 the rest.
  const parts = (process.env.PARTS ?? 'n,0,1,2').split(',')
  await Promise.all([parts.includes('n') && newcomer(), ...[0, 1, 2].map((n) => parts.includes(String(n)) && demo(n))])
  fs.writeFileSync(`${out}/faults.txt`, [...new Set([...missed.map((m) => `NOT REACHED ${m}`), ...faults])].join('\n') + '\n')
  console.log(`${fs.readdirSync(out).filter((f) => /^\d\d-[a-z-]+\.png$/.test(f)).length} screens, ${missed.length} not reached, ${faults.length} faults: ${out}/faults.txt`)
  await browser.close()
})()
