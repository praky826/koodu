/**
 * Clicks through koodu-interactive-flow-demo.html, opened as a file with the network off.
 *   node tools/flow-demo/check.cjs [WIDTHxHEIGHT] [walk|explore|story] [wide]
 * It uses only what a person can press, and fails on any page error or request.
 */
const { chromium } = require('playwright')
const path = require('path')
const [size = '390x844', part = 'all', wide] = process.argv.slice(2)
const [width, height] = size.split('x').map(Number)
const FILE = 'file://' + path.resolve(__dirname, '../../koodu-interactive-flow-demo.html')
const rows = []
const faults = []

;(async () => {
  const browser = await chromium.launch()
  const context = await browser.newContext({ viewport: { width, height }, offline: true })
  const p = await context.newPage()
  if (wide) await p.addInitScript(() => { try { localStorage.setItem('koodu_flow_demo_1_wide', '1') } catch {} })
  p.setDefaultTimeout(6000)
  p.on('pageerror', (e) => faults.push(e.message))
  p.on('console', (m) => m.type() === 'error' && faults.push(m.text()))
  p.on('request', (r) => !/^(file|blob|data):/.test(r.url()) && faults.push(`asked the network for ${r.url()}`))
  const tap = (q) => p.locator(q).first().click()
  const id = (x) => tap(`#${x}`)
  /** Some buttons look unready but still say what is missing when pressed. */
  const press = (x) => p.locator(`#${x}`).click({ force: true })
  const see = (words, where = '#main') => p.locator(where).getByText(words).first().waitFor()
  const next = () => press('guide-next')
  const at = async (name) => { const now = await p.evaluate(() => S.at); if (now !== name) throw Error(`expected ${name}, on ${now}`) }
  const ok = (yes, why) => { if (!yes) throw Error(why) }
  const src = (key) => p.locator(`[data-plant="${key}"]`).getAttribute('data-src')
  let stop = false // a walk cannot go on past a step that failed
  const check = async (name, run) => {
    if (stop) return rows.push([name, false, 'not reached'])
    try { await run(); rows.push([name, true]) } catch (e) { rows.push([name, false, e.message.split('\n').slice(0, 4).join(' ')]); stop = part !== 'explore' && rows.length < 26; if (process.env.SHOT) await p.screenshot({ path: `${process.env.SHOT}-${rows.length}.png` }) }
  }
  const tools = async (run) => { if (width >= 900) return run('#rail'); await id('demo-open'); await run('#dlg') }
  const as = (who) => tools((box) => tap(`${box} [data-do="as|${who}"]`))
  const jump = (n) => tools((box) => tap(`${box} [data-do="jump|${n - 1}"]`))

  if (part === 'all' || part === 'walk') {
    await check('1 Opens from the file, with the network off', async () => { await p.goto(FILE); await see('Experience Koodu.'); await see('made up'); await p.locator('#watch').waitFor(); await p.locator('#explore-all').waitFor(); await id('start-full') })
    await check('2 Welcome, and its four ways in', async () => {
      await see('Your people. Your courtyard. Your memories.')
      await id('w-signin'); await see('Welcome back'); await id('sign-paati'); await see('Vanakkam, Paati')
      await p.goBack(); await tools((box) => tap(box === '#rail' ? '#rail .brand' : '[data-do="landing-x"]')); await id('start-full')
      await id('w-demo'); await see('Vanakkam, Meera'); await jump(1); await id('w-invite'); await see('Meera invited you'); await jump(1); await tools((box) => tap(box === '#rail' ? '#rail .brand' : '[data-do="landing-x"]')); await id('start-full')
      await id('w-start'); await at('language')
    })
    await check('3 Language changes the words', async () => { for (const [l, w] of [['ta', 'உங்கள் மொழியைத்'], ['hi', 'अपनी भाषा'], ['kn', 'ನಿಮ್ಮ ಭಾಷೆ']]) { await id(`lang-${l}`); await see(w) } await id('lang-ta'); await next(); await see('எதெல்லாம் பிடிக்கும்'); await id('guide-back'); await id('lang-en'); await next() })
    await check('4 Interests: choose, clear, add your own, and Continue listens', async () => {
      for (const x of ['Cricket', 'Photography', 'Music']) await id(`c-like-${x}`)
      await next(); await at('interests'); await see('Nothing chosen yet')
      for (const x of ['Cricket', 'Photography', 'Music']) await id(`c-like-${x}`)
      await p.fill('#own', 'kolam'); await p.keyboard.press('Enter'); await see('Kolam'); await next(); await at('start')
    })
    await check('5 Create a courtyard, and people join', async () => {
      await next(); await at('start'); await id('way-create'); await p.fill('#yard-name', 'Marina Walkers'); await tap('[id="c-type-Fitness"]'); await tap('[id="c-draft-like-Music"]'); await id('create')
      await p.locator('#main h1', { hasText: 'Marina Walkers' }).waitFor(); await id('ask-in'); await id('inv-arjun'); await id('inv-anu'); await tap('#dlg [data-do="hide"]'); await see('3 people')
    })
    await check('6 Accept an invitation, and be a member', async () => { await tap('.back'); await id('way-join'); await see('Meera invited you to Namma Veedu.'); await id('join'); await see('Rohit is one of them now.'); await see('9 people'); await next(); await at('plant') })
    await check('7 Choose each plant, be surprised, keep the old one', async () => {
      for (const k of ['pothos', 'spider', 'prayer', 'peperomia', 'hibiscus', 'tulsi']) { await id(`pick-${k}`); ok((await src('pick')) === `${k}-4`, `${k} not shown`) }
      await id('surprise'); await id('keep'); ok((await src('pick')) === 'tulsi-4', 'the old plant was not kept')
      await tap('[data-do="target|mine"]'); await id('pick-hibiscus')
    })
    await check('8 The chosen plant is in the courtyard, and each group has its own', async () => {
      await next(); await at('courtyards'); await id('yard-mine'); ok((await src('yard-mine')) === 'hibiscus-0', 'wrong plant'); await next()
      for (const [g, k] of [['family', 'tulsi'], ['college', 'pothos'], ['cousins', 'spider'], ['club', 'prayer']]) { await id(`yard-${g}`); ok((await src(`yard-${g}`)).startsWith(k), g); await next() }
      await at('courtyards')
    })
    await check('9 Shared interests are worked out', async () => {
      await next(); await id('who-thatha'); await see('Meera and Thatha both enjoy cricket'); await id('who-paati'); await see('Meera and Paati both enjoy music'); await id('who-karthik'); await see('Nothing the same yet')
      await jump(3); await id('c-like-Football'); await jump(7); await id('who-karthik'); await see('Meera and Karthik both enjoy football'); await id('who-thatha'); await next()
    })
    await check('10 Koodu Connect: topic, other topic, listen, save', async () => {
      await at('connect'); await id('with-thatha'); await see('Which cricket match do you still remember watching?'); await id('talk-follow'); await p.locator('#the-follow').waitFor(); await tap('#why summary'); await see('Sample event, 27 December'); await id('play-starter'); await p.waitForTimeout(400); ok(await p.locator('.wave i.on').count() > 0, 'the player does not move'); await id('play-starter')
      const was = await p.locator('.starter h2').innerText(); await id('talk-other'); ok(was !== await p.locator('.starter h2').innerText(), 'same topic'); await id('talk-save'); await see('Saved for later')
      await id('with-paati'); await see('You both enjoy music'); await id('with-thatha'); await id('talk-share'); await at('respond')
    })
    await check('11, 12 See it as Thatha, answer by voice, come back', async () => {
      await next(); await at('respond'); await id('see-other'); await see('Thatha Raghavan’s view'); await id('answer-rec'); await p.waitForTimeout(1200); await id('answer-rec'); await see('commentary on the radio'); await id('send-answer'); await see('Sent.'); await id('see-back')
      await see('Thatha answered'); await see('Thatha Raghavan answered you', '#note'); await p.fill('#talk-back', 'Who had the radio?'); await p.keyboard.press('Enter'); await see('Who had the radio?'); await id('talk-item'); await see('commentary on the radio'); await next(); await next(); await at('yard')
    })
    await check('The courtyard leads to its plant, quest and journal', async () => {
      await id('switch-yard'); await id('to-yard-family'); await id('to-plant'); await at('details'); await jump(10); await id('switch-yard'); await id('to-yard-family'); await id('to-quest'); await at('quest'); await jump(10); await id('switch-yard'); await id('to-yard-family'); await id('see-all'); await at('journal'); await jump(11)
    })
    await check('17 Quests: offline, a guess, and the plant grows', async () => {
      const was = await p.evaluate(() => S.yards.family.points); await id('quest-offline'); await see('Tell the courtyard'); ok(await p.evaluate(() => S.yards.family.points) > was, 'nothing grew'); ok((await src('yard-family')) === 'tulsi-4', 'the Tulsi did not flourish'); await id('tell'); await see('The courtyard knows')
      await id('q-cousins'); await id('year-1996'); await id('quest-main'); await see('Yes, 1996.'); await next()
    })
    await check('13 Moments: piles one at a time, take, caption, voice, share', async () => {
      await at('moments'); await id('pile-cousins'); await see('1 of 2', '#dlg'); await id('turn-next'); await see('2 of 2', '#dlg'); await id('turn-next')
      await id('snap-family'); await see('Same view since breakfast', '#dlg'); await id('snap-close'); ok(!(await p.locator('#snap-family').count()), 'the snap is still there')
      await id('take'); await id('next-scene'); await id('shutter'); await p.fill('#caption', 'Paati’s tumbler'); await id('cap-voice'); await p.waitForTimeout(1200); await id('cap-voice'); await id('to-who'); await press('send-moment'); await see('Choose who sees it first', '#note'); await id('send-family'); await id('send-moment'); await see('Shared.'); await see('Paati’s tumbler'); await see('replied', '#note'); await id('shoot-done'); await see('Paati’s tumbler')
      await id('take'); await id('shutter'); await id('as-snap'); await id('to-who'); await id('send-college'); await id('send-moment'); await see('Snap sent.'); await id('shoot-done'); await next()
    })
    await check('Memories: open, listen, English, reply, answer, find, old photos', async () => {
      await at('memories'); await id('sub-voice'); await id('sub-written'); await id('sub-replies'); await id('sub-all'); await id('mem-f2'); await id('play-f2'); await p.waitForTimeout(300); await id('play-f2'); await id('english'); await see('At five every morning'); await id('rep-f2'); await p.fill('#say-f2', 'Play it for us on Sunday'); await p.keyboard.press('Enter'); await see('Play it for us on Sunday'); await see('replied', '#note')
      await tap('.back'); await id('finding'); await p.fill('#find', 'scooter'); await see('A second-hand scooter'); ok(await p.locator('#stories .line').count() === 1, 'finds too much'); await p.fill('#find', ''); await id('tab-old'); await see('The house with the long verandah'); await id('tab-wraps'); await see('This week is still unfolding.'); await see('Ready on Saturday evening'); await id('tab-stories'); await next()
    })
    await check('14 Record a memory: record, words, edit, for whom, share', async () => {
      await at('record'); await id('rec'); await p.waitForTimeout(1300); ok((await p.locator('.clock').innerText()) !== '0:00', 'the clock stands'); await id('rec'); await p.fill('#rec-text', 'Thatha hid the last laddu in the rice tin.'); await id('rec-share'); await see('It’s with them now.'); await id('rec-journal'); await see('rice tin')
    })
    await check('15, 16 Journal: entries, filters, details', async () => {
      await jump(15); await id('p-journal-family'); await see('You recorded a memory'); await see('Four of you played'); await id('k-moments'); ok(await p.locator('#feed .ent.light').count() === 0, 'activities among moments'); await see('My dosa became a map'); await id('k-memories'); await see('காலை வானொலி'); await id('k-activities'); await see('completed a quest'); ok(!(await p.locator('#feed .shot').count()), 'photos among activities')
      await id('k-all'); await id('love-f1'); ok(await p.locator('#love-f1').getAttribute('aria-pressed') === 'true', 'no heart'); await id('open-f4'); await see('A pressure cooker'); await tap('.back'); await at('journal'); await next()
    })
    await check('Plant details: stages, other plants, history', async () => { await at('details'); await id('stage-1'); await see('Two small leaves'); await id('peek-spider'); await see('It does not flower'); await id('peek-pothos'); await see('Its vines grow longer'); await id('p-plant-of-club'); await see('Growth so far'); await next() })
    await check('18 Vitality: every state changes the plant, never its stage', async () => {
      await at('vitality'); await id('vy-family'); const n = (await src('vit')).split('-')[1]; const looks = []
      for (const k of ['active', 'quiet', 'sleeping']) { await id(`v-${k}`); looks.push(await src('vit')) }
      ok(new Set(looks).size === 3, 'looks the same'); await id('v-back'); await id('good-day'); looks.push(await src('vit')); await id('good-day'); looks.push(await src('vit')); await see('Itself again'); ok(looks.every((x) => x.split('-')[1] === n), 'lost a stage'); await next()
    })
    await check('19 Throwback Detective to the end, and a small game', async () => { await at('games'); await id('clue'); await id('clue'); await p.fill('#guess', 'Thatha’s house in Kumbakonam'); await id('send-guess'); await see('A temple guest house'); await id('reveal'); await see('You knew it.'); await id('game-share'); await id('game-seen'); await see('guessed it'); await next(); await id('g-riddle'); await id('sg-1'); await see('That’s it.'); await next() })
    await check('20 Grandparent call: no without a yes, then the whole call', async () => {
      await at('call'); await press('ring'); await see('never calls without a yes', '#note'); await id('ring-paati'); await id('ring-thatha'); await id('cl-hi'); await see('in Hindi'); await id('cl-ta'); await p.fill('#ring-time', '17:15'); await see('5:15'); await id('ok-yes'); await id('ring'); await see('வணக்கம்')
      await p.locator('#ring-seen').waitFor({ timeout: 15000 }); await see('sent word', '#note'); await id('ring-seen'); await see('Gilli').catch(() => see('கில்லி')); await next(); await next()
    })
    await check('21 Weekly wrap, every slide', async () => { await at('wrap'); for (let n = 0; n < 6; n++) await id('slide-next'); await see('7 of 7'); await id('slide-back'); await see('6 of 7'); await id('play-wrap'); await id('p-wrap-of-college'); await see('A week in VIT Room 204'); await next() })
    await check('22 Profile: interests change what is suggested', async () => {
      await at('profile'); await see('You both enjoy', '#recs'); const was = await p.locator('#recs').innerText(); await id('c-like-Cooking'); ok(was !== await p.locator('#recs').innerText(), 'suggestions stay'); await p.fill('#my-name', 'Meera K'); await id('n-replies'); ok(await p.locator('#n-replies').getAttribute('aria-checked') === 'false', 'switch'); await id('pl-ta'); await see('மொழி'); await id('pl-en'); await id('n-likes')
      await as('thatha'); await jump(7); await as('thatha'); await id('who-meera'); await see('Nothing shared yet'); await as('meera')
    })
    await check('23 Back and Continue, across all the steps', async () => { await jump(1); for (let n = 1; n < 21; n++) { await next(); ok(await p.evaluate(() => S.step) === n, `stuck before step ${n + 1}`) } await next(); await see('That is Koodu.'); await next(); for (let n = 20; n > 14; n--) await id('guide-back'); ok(await p.evaluate(() => S.step) === 14, 'Back') })
    await check('Closing it and opening it again goes on from there', async () => { await p.goto('about:blank'); await p.goto(FILE); await id('resume'); ok(await p.evaluate(() => S.step) === 14 && await p.evaluate(() => S.made), 'forgot') })
    await check('24 Reset and start over', async () => { await tools((box) => tap(`${box} [data-do="ask-reset"]`)); await id('reset-yes'); await see('Experience Koodu.'); ok(!(await p.evaluate(() => S.made)), 'kept things'); await id('start-full'); await next(); await next(); await next(); ok(await p.locator('#guide-next').getAttribute('aria-disabled') === 'true', 'gate'); await tap('[data-do="skip"]'); await at('plant') })
  }
  if (part === 'all' || part === 'explore') {
    await check('Explore opens every part', async () => { await p.goto('about:blank'); await p.goto(FILE); await id('explore-all'); for (const x of ['home', 'courtyards', 'moments', 'memories', 'journal', 'details', 'vitality', 'connect', 'match', 'quest', 'games', 'wrap', 'call', 'profile', 'start', 'plant']) { await id(`x-${x}`); await at(x); await p.goBack(); await at('explore') } })
    await check('Paati tells a Tamil story, the family sees it, the hostel does not', async () => {
      await id('x-home'); await as('paati'); await see('Vanakkam, Paati'); ok(await p.locator('.yard').count() === 1, 'Paati sees too much'); await jump(14); await as('paati'); await id('rec'); await p.waitForTimeout(1100); await id('rec'); await p.locator('#rec-text').waitFor(); await id('rec-share'); await see('மொட்டை மாடி அப்பளம்'); await as('meera'); await jump(15); await see('மொட்டை மாடி அப்பளம்')
      const it = await p.evaluate(() => S.items.at(-1).id); await as('rohit'); await p.evaluate((x) => go('item', { open: x }), it); await see('There is nothing here')
    })
    await check('Rohit shares from the hostel, and friends answer', async () => { await jump(12); await as('rohit'); await id('take'); await id('shutter'); await p.fill('#caption', 'Rohit was here'); await id('to-who'); ok(await p.locator('[id^=send-]').count() === 2, 'wrong courtyards'); await id('send-college'); await id('send-moment'); await p.locator('.replies li:not(.typing)').first().waitFor(); await as('thatha'); ok(!(await p.locator('#main').innerText()).includes('Rohit was here'), 'seen by Thatha') })
    await check('A memory for some people stays with them', async () => { await jump(14); await as('paati'); await id('mode-text'); await p.fill('#rec-text', 'The secret is a pinch of jaggery.'); await id('to-people'); await id('rp-amma'); await id('rec-share'); await as('thatha'); await p.evaluate(() => go('journal')); ok(!(await p.locator('#feed').innerText()).includes('jaggery'), 'Thatha can see it') })
    await check('Every button on every screen has something behind it', async () => {
      const bad = await p.evaluate(() => { const out = new Set(); S.me = 'meera'; for (const s of Object.keys(SCREENS)) { go(s); for (const b of document.querySelectorAll('button:not([type=submit])')) { const d = b.dataset.do; if (d ? !DO[d.split('|')[0]] && !d.startsWith('play|') : !b.closest('form')) out.add(`${s}: ${b.outerHTML.slice(0, 80)}`) } } return [...out] })
      ok(!bad.length, bad.join(' ; '))
    })
    await check('Nothing is wider than the screen, and no button is nameless', async () => { const bad = await p.evaluate(() => { const out = []; for (const s of Object.keys(SCREENS)) { go(s); const m = document.querySelector('#main'); if (m.scrollWidth > m.clientWidth + 1) out.push(`${s} is too wide`); for (const b of document.querySelectorAll('button')) if (!(b.getAttribute('aria-label') || b.innerText.trim())) out.push(`${s}: ${b.outerHTML.slice(0, 60)}`) } return out }); ok(!bad.length, bad.slice(0, 5).join(' ; ')) })
    if (width >= 900) await check('A phone on a laptop, and full width by a button', async () => {
      const wideNow = () => p.evaluate(() => document.querySelector('#stage').offsetWidth)
      const was = await wideNow(); ok(wide ? was > 600 : was === 390, `it is ${was} wide`); await id('shape'); ok(wide ? await wideNow() === 390 : await wideNow() > 600, 'did not change'); await id('shape')
      await p.evaluate(() => { go('home'); show('yards') }); const [a, b] = await p.evaluate(() => ['#stage', '#dlg'].map((q) => { const r = document.querySelector(q).getBoundingClientRect(); return [r.left, r.right] })); ok(b[0] >= a[0] && b[1] <= a[1], 'the dialog leaves the phone'); await p.evaluate(() => hide())
    })
    await check('The keyboard alone can begin, choose and close a dialog', async () => { await p.evaluate(() => { DO.reset() }); await p.locator('#start-full').focus(); await p.keyboard.press('Enter'); await at('welcome'); await p.locator('#w-start').focus(); await p.keyboard.press('Enter'); await p.locator('#lang-ta').focus(); await p.keyboard.press('Space'); await see('உங்கள் மொழியைத்'); ok(await p.evaluate(() => document.activeElement.id) === 'lang-ta', 'lost the focus'); await p.evaluate(() => show('tools')); await p.keyboard.press('Escape'); ok(!(await p.evaluate(() => document.querySelector('#dlg').open)), 'still open') })
  }
  if (part === 'all' || part === 'story') {
    stop = false
    const film = () => p.evaluate(() => ({ n: film.n, done: film.done, words: film.words, vt, on: document.querySelector('#stage2').checkVisibility({ visibilityProperty: true }), one: document.querySelector('#stage').checkVisibility({ visibilityProperty: true }) }))
    const until = (n, ms = 40000) => p.waitForFunction((k) => film.done || (film.n >= k && film.rush === false), n, { timeout: ms, polling: 50 })
    const faster = () => p.evaluate(() => { film.pace = 8; rate = 8 })
    await check('Story: Start plays by itself, on two phones', async () => {
      await p.goto('about:blank'); await p.goto(FILE); await p.evaluate(() => { DO.reset() }); await id('watch'); await p.locator('#tale .words', { hasText: /./ }).waitFor()
      const now = await film(); ok(width >= 900 ? now.on && now.one : now.on !== now.one, 'the wrong number of phones'); ok(await p.locator('#main').evaluate((el) => el.closest('[inert]') !== null), 'the phones can be pressed')
    })
    await check('Story: Pause stops it, Play goes on, and speed changes', async () => {
      await id('film-play'); const was = await film(); await p.waitForTimeout(900); const now = await film(); ok(was.vt === now.vt && was.words === now.words, 'it went on'); await id('film-play'); await p.waitForTimeout(500); ok((await film()).vt > now.vt, 'it did not go on')
      for (const x of ['1.5×', '2×', '1×']) { await id('film-speed'); ok((await p.locator('#film-speed').innerText()) === x, `not ${x}`) }
    })
    await check('Story: next part, a later part, the one before, and one seen already', async () => {
      await id('film-next'); await until(1); ok((await film()).n === 1, 'next'); await id('part-4'); await until(4); ok((await film()).n === 4, 'jump'); await id('film-play'); await id('film-back'); ok([3, 4].includes((await film()).n), 'back'); await id('part-0'); await p.waitForTimeout(300); ok((await film()).n === 0, 'first')
    })
    await check('Story: Try it yourself leaves two people behind and one phone that works', async () => { await id('film-out'); await at('home'); ok(await p.evaluate(() => !film && !document.querySelector('#stage').inert && !document.querySelector('#stage2').offsetWidth), 'still playing'); await id('yard-family').catch(() => tap('.yard')); await at('yard') })
    await check('Story: all ten parts to the end, with what both people did', async () => {
      await p.goto('about:blank'); await p.goto(FILE); await id('watch'); await faster(); await p.waitForFunction(() => film.done, null, { timeout: 100000, polling: 200 }); await p.getByText('That is Koodu.').waitFor()
      const kept = await p.evaluate(() => { const all = S.items.filter((x) => x.g === 'mine'); return { kinds: [...new Set(all.map((x) => x.kind))], by: [...new Set(all.flatMap((x) => [x.by, ...(x.replies || []).map((y) => y.by)]))], grown: stageOf(S.yards.mine) } })
      for (const k of ['talk', 'moment', 'memory']) ok(kept.kinds.includes(k), `no ${k}`); for (const w of ['meera', 'thatha']) ok(kept.by.includes(w), `${w} did nothing`); ok(kept.grown === 4, 'the plant did not grow')
      await id('film-again'); ok((await film()).n === 0 && !(await film()).done, 'does not begin again')
    })
  }
  for (const [name, good, why] of rows) console.log(`${good ? 'ok  ' : 'FAIL'} ${name}${good ? '' : `: ${why}`}`)
  console.log(`${size}: ${rows.filter((r) => r[1]).length} of ${rows.length}. Page errors: ${faults.length ? [...new Set(faults)].join('; ') : 'none'}`)
  await browser.close()
  process.exit(rows.every((r) => r[1]) && !faults.length ? 0 : 1)
})()
