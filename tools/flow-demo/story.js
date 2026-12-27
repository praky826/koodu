/* The story: it plays the walkthrough by itself, on two phones that share one state.
   Everything on screen happens by pressing the real buttons, so nothing here is a recording. */

/* --- three screens only the story needs --- */
const STORY_SCREENS = {
  asleep: () => `<div class="lock"><p class="sm">Sunday, 27 December</p><div class="big">6:10</div>${S.ping ? `<button class="ping arrive" id="ping" data-do="wake">${face(S.ping.by)}<span class="g"><b>${h(S.ping.title)}</b><span class="sm mu" style="display:block">${h(S.ping.words)}</span></span></button>` : ''}</div>`,
  invited() {
    const y = S.yards.mine
    return `<div class="screen narrow">${mini('hibiscus-4', 'height:270px;border-radius:26px')}<h1 style="margin-top:22px">${h(short('meera'))} invited you</h1><div class="rw" style="margin:14px 0 24px">${faces(y.members)}<span class="mu">${h(y.name)}</span></div>${btn('Join', 'enter', 'wide', '', 'enter')}</div>`
  },
  handset() {
    const r = S.ring
    const lines = CALLS[r.lang]
    const state = S.ringing ? (r.line < 0 ? 'Koodu is calling' : 'On the call') : r.sent ? 'Call ended' : 'Sunday, 27 December'
    return `<div class="lock handset">${S.ringing || r.sent ? `<div class="ringer ${S.ringing && r.line < 0 ? 'on' : ''}">${MARK}</div><b style="font:400 1.75rem/1.2 var(--serif)">Koodu</b>` : '<div class="big">6:30</div>'}<p class="sm">${state}</p>
      ${r.line >= 0 ? `<ul class="talk">${lines.slice(0, r.line + 1).slice(-3).map(([w, own, en]) => `<li class="${w === 't' ? 'them' : ''}"><small>${w === 't' ? 'Paati' : 'Koodu'}</small><span lang="${r.lang}">${own}</span>${en ? `<small>${en}</small>` : ''}</li>`).join('')}</ul>` : ''}<p class="xs mu" style="margin-top:auto">A simulated call</p></div>`
  },
}
Object.assign(DO, {
  wake() { S.ping = null; go('invited') },
  enter() {
    const y = S.yards.mine
    if (!y.members.includes(S.me)) { y.members.push(S.me); add({ g: 'mine', kind: 'joined', by: S.me }) }
    S.asked = ''
    go('yard', { g: 'mine' })
    inSeat(0, () => pop(`<b>${h(full('thatha'))} joined.</b>`, 'thatha'))
  },
  watch: () => startFilm(),
  'film-play': () => hold(!held),
  'film-next': () => skipOn(),
  'film-back': () => skipBack(),
  'film-part': (n) => toPart(+n),
  'film-speed'() { film.pace = { 1: 1.5, 1.5: 2, 2: 1 }[film.pace]; if (!film.rush) rate = film.pace * BASE; if (film.pace > 1) hushVoice(); reel() },
  'film-sound'() { S.sound = !S.sound; if (!S.sound) hushVoice(); reel() },
  'film-out': () => leaveFilm(),
})
const hushVoice = () => { try { speechSynthesis.cancel() } catch { /* no voices here */ } }

/* --- the hands --- */
const wait = (ms) => new Promise((ok) => later(ms, ok))
const phoneEl = (n) => document.getElementById(n ? 'stage2' : 'stage')
const find = (n, q) => document.querySelector(`#dlg[open] ${q}`) ?? phoneEl(n).querySelector(q)
function turn(n) {
  if (film.on === n && document.body.dataset.on === String(n)) return
  film.on = n
  document.body.dataset.on = n
}
async function look(n, q) {
  let el = find(n, q)
  for (let k = 0; !el && k < 40; k++) { await wait(120); el = find(n, q) }
  if (!el) throw Error(`The story looked for ${q} on phone ${n + 1}, on ${inSeat(n, () => S.at)}, and it is not there.`)
  return el
}
/** Scrolls only inside the phone. */
async function reveal(n, q, at = 0.5) {
  const el = await look(n, q)
  let box = el.parentElement
  while (box && !(box.scrollHeight > box.clientHeight + 2 && /auto|scroll/.test(getComputedStyle(box).overflowY))) box = box.parentElement
  if (!box) return
  const [a, b] = [el.getBoundingClientRect(), box.getBoundingClientRect()]
  if (a.top >= b.top + 20 && a.bottom <= b.bottom - 20 && at === 0.5) return
  box.scrollTo({ top: Math.max(0, box.scrollTop + a.top - b.top - (b.height - Math.min(a.height, b.height)) * at), behavior: film.rush ? 'auto' : 'smooth' })
  await wait(620)
}
function point(el, press = false) {
  const hand = $('#hand')
  const r = el.getBoundingClientRect()
  hand.style.translate = `${r.left + Math.min(r.width * 0.5, r.width - 14)}px ${r.top + Math.min(r.height * 0.6, 60)}px`
  hand.classList.add('on')
  hand.classList.toggle('press', press)
}
async function tap(n, q, after = 1000) {
  turn(n)
  await reveal(n, q)
  point(await look(n, q)); await wait(560)
  point(await look(n, q), true); await wait(170)
  const el = await look(n, q)
  inSeat(n, () => el.click())
  $('#hand').classList.remove('press')
  await wait(after)
}
async function type(n, q, words, pace = 48) {
  turn(n)
  await reveal(n, q)
  point(await look(n, q)); await wait(450)
  for (let k = 1; k <= words.length; k++) {
    const el = await look(n, q)
    inSeat(n, () => { el.value = words.slice(0, k); el.dispatchEvent(new Event('input', { bubbles: true })) })
    await wait(pace)
  }
  await wait(420)
}
async function send(n, q) { // the round button at the end of a reply
  const go2 = `${q} ~ button`
  point(await look(n, go2)); await wait(420); point(await look(n, go2), true); await wait(150)
  const form = (await look(n, q)).form
  inSeat(n, () => form.requestSubmit())
  $('#hand').classList.remove('press')
  await wait(900)
}
/** Something leaves one phone and lands on the other. */
async function fly(from, icon) {
  if (!film.rush && document.body.clientWidth >= 900 && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const [a, b] = [from, 1 - from].map((n) => phoneEl(n).getBoundingClientRect())
    const el = document.createElement('span')
    el.className = 'gift'
    el.innerHTML = i(icon)
    document.body.append(el)
    const y = a.top + a.height * 0.45
    const [x0, x1] = [a.left + a.width / 2 - 26, b.left + b.width / 2 - 26]
    el.animate([{ translate: `${x0}px ${y}px`, scale: 0.4, opacity: 0 }, { translate: `${(x0 * 3 + x1) / 4}px ${y - 70}px`, scale: 1, opacity: 1, offset: 0.25 }, { translate: `${(x0 + x1 * 3) / 4}px ${y - 70}px`, scale: 1, opacity: 1, offset: 0.75 }, { translate: `${x1}px ${y}px`, scale: 0.4, opacity: 0 }], { duration: 1300, easing: 'ease-in-out' }).onfinish = () => el.remove()
  }
  await wait(1200)
}
async function say(words, after = 1500) { film.words = words; tale(); await wait(after) }
const visit = (n, at, more = {}) => { turn(n); inSeat(n, () => go(at, more)) }
const lastOf = (kind) => S.items.filter((x) => x.kind === kind).at(-1).id
const nudge = (n, html, who2) => inSeat(n, () => pop(html, who2))
const together = (fn) => [1, 0].forEach((n) => inSeat(n, fn))

/* --- the parts --- */
const FILM = [
  ['Meera joins', 15, async () => {
    await say('Meera lives far from her grandfather.', 1900)
    await tap(0, '#w-start')
    await say('She picks a language.', 500)
    await tap(0, '#lang-ta', 1300); await tap(0, '#lang-en', 500); await tap(0, '[data-do="onward|interests"]')
    await say('And what she enjoys.', 500)
    for (const x of ['Cricket', 'Music', 'Photography']) await tap(0, `#c-like-${x}`, 250)
    await tap(0, '#likes-next')
  }],
  ['A new courtyard', 28, async () => {
    await say('She makes a private place for the two of them.', 700)
    await tap(0, '#way-create'); await type(0, '#yard-name', 'Verandah Club'); await tap(0, '#create', 1500)
    await say('She asks Thatha in.', 400)
    await tap(0, '#ask-in'); await tap(0, '#inv-thatha', 500)
    await fly(0, 'plus')
    inSeat(1, () => { S.ping = { by: 'meera', title: 'Meera invited you', words: S.yards.mine.name }; draw() })
    inSeat(0, () => hide())
    await say('His phone lights up.', 1000)
    await tap(1, '#ping', 1500); await tap(1, '#enter', 1700)
    await say('They choose a plant to grow.', 500)
    visit(0, 'plant', { target: 'mine' }); await wait(900)
    await tap(0, '#pick-spider', 700); await tap(0, '#pick-hibiscus', 1100); await tap(0, '#plant-it', 1300)
    await say('One seed. Both phones.', 2300)
  }],
  ['Something to ask', 56, async () => {
    await say('What do they have in common?', 400)
    visit(0, 'match', { who: 'thatha', g: 'mine' }); await wait(2300)
    await tap(0, '#to-connect', 1500)
    await say('Koodu suggests a question.', 1300)
    await tap(0, '#talk-share', 600); await fly(0, 'chat')
    nudge(1, '<b>Meera asked you something</b>', 'meera')
    await say('Thatha gets it.', 900)
    await tap(1, '[data-do="go|home"]', 900); await tap(1, '#away', 900); await tap(1, '#news-ask', 1600)
    await say('He would rather talk than type.', 500)
    await tap(1, '#answer-rec', 3600); await tap(1, '#answer-rec', 2000); await tap(1, '#send-answer', 500)
    await fly(1, 'mic')
    nudge(0, '<b>Thatha Raghavan answered you</b>', 'thatha')
    await say('Meera hears him.', 700)
    await tap(0, '#play-said', 3600)
    await say('So she asks more.', 300)
    await type(0, '#talk-back', 'Whose radio was it?'); await send(0, '#talk-back')
    await fly(0, 'chat')
    const id = lastOf('talk')
    await tap(1, '[data-do="go|home"]', 500); await tap(1, '#yard-mine', 700); await tap(1, `#open-${id}`, 900)
    await tap(1, `#love-${id}`, 500); await tap(1, `#rep-${id}`, 500)
    await type(1, `#say-${id}`, 'Our neighbour’s. The whole street came.'); await send(1, `#say-${id}`)
    await fly(1, 'heart')
    await tap(0, '#talk-item', 1800)
    await say('One question became a conversation.', 1900)
  }],
  ['A moment', 37, async () => {
    await say('The next day, Meera finds a carrom board.', 500)
    visit(0, 'yard', { g: 'mine' }); await wait(700)
    await tap(0, '.do4 [data-do="camera"]', 900); await tap(0, '#shutter', 700)
    await type(0, '#caption', 'Game on Sunday?'); await tap(0, '#to-who', 700); await tap(0, '#send-mine', 500); await tap(0, '#send-moment', 500)
    await fly(0, 'cam')
    nudge(1, '<b>1 new moment</b><small>Verandah Club</small>', 'meera')
    await say('It lands on Thatha’s phone.', 500)
    await tap(1, '.dock [data-do="go|moments"]', 900); await tap(1, '#pile-mine', 1500)
    const id = lastOf('moment')
    await tap(1, `#vlaugh-${id}`, 500); await tap(1, `#vrep-${id}`, 500)
    await type(1, `#say-${id}`, 'Bring the striker. I will win.'); await send(1, `#say-${id}`)
    inSeat(1, () => hide()); await fly(1, 'chat')
    await tap(0, '#shoot-done', 600); await reveal(0, `#open-${id}`, 0.1); await wait(1700)
    await say('Snaps are for the silly ones. They open once.', 700)
    await reveal(0, '#snap-family'); await tap(0, '#snap-family', 1900); await tap(0, '#snap-close', 1300)
  }],
  ['A story to keep', 35, async () => {
    await say('Thatha has a story.', 500)
    visit(1, 'yard', { g: 'mine' }); await wait(600)
    await tap(1, '.do4 [data-do="tell-story"]', 900); await tap(1, '#rec', 4000)
    await say('He tells it in Tamil.', 300)
    await tap(1, '#rec', 2700)
    await say('His words are written down.', 1400)
    await tap(1, '#rec-share', 500); await fly(1, 'mic')
    nudge(0, '<b>Thatha Raghavan left a memory</b>', 'thatha')
    visit(0, 'yard', { g: 'mine' }); await wait(700)
    const id = lastOf('memory')
    await tap(0, `#open-${id}`, 900); await tap(0, `#play-${id}`, 2400)
    await say('Meera reads it in English.', 300)
    await tap(0, '#english', 2600)
    await tap(0, `#rep-${id}`, 500); await type(0, `#say-${id}`, 'Teach me on Sunday?'); await send(0, `#say-${id}`)
    await fly(0, 'heart'); await wait(1300)
  }],
  ['Today’s quest', 15, async () => {
    await say('Each day, one small thing to do.', 500)
    visit(0, 'yard', { g: 'mine' }); await wait(600)
    await tap(0, '#to-quest', 2300)
    await say('She calls him. Then she says so.', 700)
    await tap(0, '#quest-offline', 2300); await tap(0, '#tell', 1200)
    visit(1, 'yard', { g: 'mine' })
    await tap(0, '#see-plant', 1500)
    await say('Every bit of it feeds the plant.', 2200)
  }],
  ['It grows', 34, async () => {
    together(() => go('yard', { g: 'mine' }))
    await say('Weeks go by. Sped up here.', 1700)
    for (const points of [46, 64, 93]) { S.yards.mine.points = points; S.rain = 'mine'; inSeat(0, () => draw()); await wait(2300) }
    await say('It flowers, for both of them.', 2600)
    S.yards.mine.vit = 'quiet'; inSeat(0, () => draw())
    await say('Then a few quiet days.', 2600)
    S.yards.mine.vit = 'sleeping'; inSeat(0, () => draw())
    await say('The leaves dry. The plant stays. Nobody is blamed.', 3300)
    await say('One small moment starts it again.', 300)
    await tap(1, '.do4 [data-do="camera"]', 700); await tap(1, '#next-scene', 500); await tap(1, '#shutter', 500); await type(1, '#caption', 'Coffee is ready'); await tap(1, '#to-who', 500); await tap(1, '#send-mine', 400); await tap(1, '#send-moment', 300)
    await fly(1, 'cam')
    together(() => go('yard', { g: 'mine' })); await wait(1700)
    S.yards.mine.vit = 'active'; S.rain = 'mine'; inSeat(0, () => draw())
    await say('A few good days, and it is fresh.', 3000)
  }],
  ['A game', 21, async () => {
    await say('The family plays too. Whose house is this?', 400)
    inSeat(1, () => go('journal', { g: 'family', kind: 'all' }))
    visit(0, 'yard', { g: 'family' }); await wait(500)
    await tap(0, '.do4 [data-do="go|games"]', 1200)
    await tap(0, '#clue', 1000); await tap(0, '#clue', 1100)
    await type(0, '#guess', 'Thatha’s house!'); await tap(0, '#send-guess', 1300)
    await tap(0, '#reveal', 1400); await reveal(0, '#game-share', 0.8); await wait(1300)
    await tap(0, '#game-share', 400); await fly(0, 'dice')
    await say('Thatha knew all along.', 2300)
  }],
  ['A call for Paati', 28, async () => {
    inSeat(1, () => { S.me = 'paati'; go('handset') })
    await say('Paati prefers a phone call.', 800)
    visit(0, 'call', { g: 'family' }); S.ring = { ...fresh().ring }; inSeat(0, () => draw()); await wait(700)
    await tap(0, '#ring-paati', 500); await tap(0, '#cl-ta', 400)
    await say('She said yes first. Always.', 300)
    await tap(0, '#ok-yes', 700); await tap(0, '#ring', 600)
    turn(1)
    await say('Koodu rings, and asks for Meera.', 1500)
    while (!S.ring.sent) await wait(300)
    await wait(900); await fly(1, 'call')
    await say('Her answer comes home.', 500)
    await tap(0, '#ring-seen', 2600)
  }],
  ['The week', 23, async () => {
    inSeat(1, () => { S.me = 'thatha'; go('wrap', { g: 'family', slide: 0 }) })
    await say('On Saturday, the week looks back.', 500)
    await tap(0, '.dock [data-do="go|memories"]', 700); await tap(0, '#tab-wraps', 800); await tap(0, '#wrap-family', 2000)
    const all = inSeat(0, () => slides().length)
    for (let k = 1; k < all; k++) { together(() => { S.slide = k; draw() }); await wait(k === 1 ? 2800 : 2300) }
    together(() => go('yard', { g: 'mine' }))
    await say('Two people. One courtyard.', 2400)
  }],
]

/* --- playing it --- */
/** A little quicker than written: about four minutes from end to end. */
const BASE = 1.2
function startFilm() {
  hush()
  S = { ...fresh(), at: 'welcome', sound: false }
  S.likes.meera = []
  S.draft.name = ''
  for (const k in last) delete last[k]
  drawn.length = 0
  seats[1] = { ...viewOf(fresh()), me: 'thatha', at: 'asleep', ping: null }
  film = { n: 0, on: 0, words: '', shots: [], pace: 1, rush: false, done: false, began: 0 }
  seat = 0; held = false; rate = BASE
  document.body.classList.remove('framed')
  document.body.classList.add('onair')
  document.body.dataset.on = 0
  for (const id of ['stage', 'stage2']) document.getElementById(id).inert = true
  $('#rail').innerHTML = ''
  draw(true); inSeat(1, () => draw(true))
  tale(); reel()
  $('#film-play').focus()
  run(0)
}
const shotOf = () => JSON.stringify([S, seats[1]])
function restore(text) {
  hush()
  if (dlg) { dlg = null; $('#dlg').close(); $('#dlg').removeAttribute('style'); document.querySelectorAll('.dim').forEach((el) => el.classList.remove('dim')) }
  seat = 0
  ;[S, seats[1]] = JSON.parse(text)
  drawn.length = 0
  for (const id of ['note', 'note2']) document.getElementById(id).innerHTML = ''
  $('#hand').classList.remove('on')
  draw(true); inSeat(1, () => draw(true))
}
let runs = 0
async function run(n) {
  const mine = ++runs
  try {
    for (; n < FILM.length; n++) {
      if (mine !== runs) return
      film.n = n; film.done = false; film.began = vt
      film.shots[n] ??= shotOf()
      if (film.rush !== false && n >= film.rush) { film.rush = false; rate = film.pace * BASE; document.body.classList.remove('rush') }
      film.words = ''
      tale(); reel()
      await FILM[n][2]()
    }
    if (mine !== runs) return
    film.done = true; film.rush = false; rate = film.pace * BASE
    document.body.classList.remove('rush')
    $('#hand').classList.remove('on')
    tale(); reel()
  } catch (e) {
    if (mine !== runs || !film) return
    console.error(e.message)
    film.words = 'The story lost its place. Choose a part below.'
    tale(); hold(true)
  }
}
function hold(on) {
  if (film.done) return startFilm()
  held = on
  if (on) hushVoice()
  document.body.classList.toggle('held', on)
  reel()
}
/** A part that has been seen begins from its own start. One that has not is played through quickly first. */
function toPart(n) {
  hold2()
  if (film.shots[n]) { film.rush = false; rate = film.pace * BASE; document.body.classList.remove('rush'); restore(film.shots[n]); turn(0); run(n); return }
  film.rush = n
  rate = 70
  document.body.classList.add('rush')
  if (film.done) return
  reel()
}
function hold2() { held = false; document.body.classList.remove('held') }
const skipOn = () => { if (film.done) return; if (film.n < FILM.length - 1) toPart((film.rush === false ? film.n : film.rush) + 1 < FILM.length ? (film.rush === false ? film.n : film.rush) + 1 : film.n) }
const skipBack = () => { film.done = false; toPart(vt - film.began > 5000 * rate || !film.n ? film.n : film.n - 1) }
function leaveFilm() {
  runs++
  const kept = film
  hush()
  if (dlg) { dlg = null; $('#dlg').close(); $('#dlg').removeAttribute('style'); document.querySelectorAll('.dim').forEach((el) => el.classList.remove('dim')) }
  sit(0)
  film = null; held = false; rate = 1
  document.body.classList.remove('onair', 'held', 'rush')
  for (const id of ['stage', 'stage2']) document.getElementById(id).inert = false
  for (const id of ['tale', 'reel', 'main2', 'top2', 'foot2', 'note2']) document.getElementById(id).innerHTML = ''
  $('#hand').classList.remove('on')
  Object.assign(S, { me: 'meera', guided: false, rec: { ...fresh().rec }, shoot: null, sound: true, ringing: false })
  shape()
  if (kept) go('home')
}
function tale() {
  const [name] = FILM[film.n]
  $('#tale').innerHTML = film.done
    ? `<h1>That is Koodu.</h1><p class="xs mu">Sample people, and simulated voices and calls.</p><div class="ends">${btn('Try it yourself', 'film-out', '', '', 'film-try')}${btn('Watch again', 'watch', 'q', 'play', 'film-again')}</div>`
    : `<p class="part">${film.rush === false ? name : `To ${FILM[film.rush][0].toLowerCase()}`}</p><p class="words">${film.rush === false ? h(film.words) : '…'}</p>`
}
function reel() {
  const icon = held || film.done ? i('play') : '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M8.500 6v12M15.500 6v12" stroke-width="3"/></svg>'
  const focus = document.activeElement?.id
  $('#reel').innerHTML = `<div class="parts">${FILM.map(([name, secs], n) => `<button id="part-${n}" data-do="film-part|${n}" aria-label="Part ${n + 1}, ${name}" title="${name}" class="${n < film.n || film.done ? 'was' : n === film.n ? 'now' : ''}"><i style="--secs:${secs / film.pace / BASE}s"></i></button>`).join('')}</div>
    <div class="keys"><button class="rnd" id="film-back" data-do="film-back" aria-label="Previous part">${i('back')}</button><button class="rnd big" id="film-play" data-do="film-play" aria-label="${film.done ? 'Watch again' : held ? 'Play' : 'Pause'}">${icon}</button><button class="rnd" id="film-next" data-do="film-next" aria-label="Next part" ${film.n >= FILM.length - 1 ? 'aria-disabled="true"' : ''}>${i('go')}</button>
      <span class="g sm mu">${film.n + 1} of ${FILM.length}</span><button class="txt" id="film-speed" data-do="film-speed" aria-label="Speed, ${film.pace} times">${film.pace}×</button><button class="txt" id="film-sound" data-do="film-sound" aria-pressed="${S.sound}">${S.sound ? 'Sound on' : 'Sound off'}</button><button class="txt" id="film-out" data-do="film-out">Try it yourself</button></div>`
  if (focus) document.getElementById(focus)?.focus({ preventScroll: true })
}
addEventListener('keydown', (e) => { if (film && e.key === ' ' && !e.target.closest?.('button')) { e.preventDefault(); hold(!held) } })
