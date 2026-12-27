/* How the walkthrough works: one state object, screens drawn from it, and actions that change it. */
const STEPS = [
  ['welcome', 'Welcome'], ['language', 'Language'], ['interests', 'Interests'], ['start', 'Create or join'],
  ['plant', 'Choose a plant'], ['courtyards', 'My courtyards'], ['match', 'Shared interests'], ['connect', 'Koodu Connect'],
  ['respond', 'Both sides of a talk'], ['yard', 'Inside a courtyard'], ['quest', 'Daily quest'], ['moments', 'Moments'],
  ['memories', 'Memories'], ['record', 'Record a memory'], ['journal', 'Around the courtyard'], ['details', 'Plant details'],
  ['vitality', 'Plant vitality'], ['games', 'Games'], ['call', 'Grandparent call'], ['wrap', 'Weekly wrap'], ['profile', 'Profile'],
]
const OPTIONAL = ['start', 'match', 'respond', 'record', 'vitality', 'games', 'call']
const KEY = 'koodu_flow_demo_1'
/* While the story plays there are two phones. `seat` is the one being drawn or touched: 0 is Meera's, 1 the other. */
let film = null
let seat = 0
const stageEl = () => document.getElementById(seat ? 'stage2' : 'stage')
const $ = (q, from) => {
  if (from) return from.querySelector(q)
  if (/^#(stage|top|main|foot|note)$/.test(q)) return document.getElementById(q.slice(1) + (seat ? '2' : ''))
  return (film && stageEl().querySelector(q)) || document.querySelector(q)
}
const $$ = (q, from = stageEl()) => [...from.querySelectorAll(q)]
/** What belongs to one phone. Everything else in S is shared by both. */
const VIEW = ['at', 'trail', 'me', 'lang', 'g', 'who', 'topic', 'answer', 'shoot', 'kind', 'tab', 'sub', 'find', 'finding', 'open', 'shown', 'rec', 'peek', 'stageAt', 'vit', 'back', 'small', 'smallPick', 'slide', 'custom', 'guess', 'way', 'done', 'told', 'ping']
const seats = [{}, {}]
const viewOf = (from) => Object.fromEntries(VIEW.map((k) => [k, from[k]]))
function sit(n) { if (n === seat) return; seats[seat] = viewOf(S); Object.assign(S, seats[n]); seat = n }
function inSeat(n, fn) { const was = seat; if (film) sit(n); try { return fn() } finally { if (film) sit(was) } }

/* --- pictures: plain data made into addresses once, so that no screen repeats them --- */
const urls = {}
function pic(name) {
  if (!urls[name] && PICTURES[name]) {
    try {
      const raw = atob(PICTURES[name])
      const bytes = Uint8Array.from(raw, (c) => c.charCodeAt(0))
      urls[name] = URL.createObjectURL(new Blob([bytes], { type: 'image/webp' }))
    } catch {
      urls[name] = `data:image/webp;base64,${PICTURES[name]}`
    }
  }
  return urls[name] ?? ''
}

/* --- state --- */
function fresh() {
  return {
    at: 'landing', trail: [], guided: false, step: 0, best: 0, tick: 0,
    me: 'meera', lang: 'en', name: 'Meera', likes: Object.fromEntries(Object.entries(PEOPLE).map(([k, p]) => [k, [...p[3]]])),
    g: 'family', target: 'family', way: '', draft: { name: '', type: 'Family', likes: [] }, made: false, joined: false,
    pickedPlant: '', yards: JSON.parse(JSON.stringify(YARDS)), items: JSON.parse(JSON.stringify(ITEMS)),
    who: 'thatha', topic: 0, talk: null, saved: [], answer: '', answerBy: 'text',
    done: {}, told: {}, guess: '', seen: {}, snap: {},
    shoot: null, kind: 'all', tab: 'stories', sub: 'all', find: '', finding: false, open: '', shown: {},
    rec: { stage: 'idle', secs: 0, lang: '', title: '', text: '', to: 'yard', people: [], mode: 'voice', for: '' },
    peek: '', stageAt: -1, vit: 'active', back: 0,
    game: { clues: 1, guess: '', sent: false, open: false, shared: false }, small: '', smallPick: -1,
    ring: { who: 'thatha', lang: 'ta', time: '18:30', ok: '', line: -1, sent: false }, slide: 0,
    notify: { replies: true, moments: true, quest: true, wrap: true }, showLikes: true, sound: true, custom: '',
  }
}
let S = fresh()
let dlg = null
try {
  const kept = JSON.parse(localStorage.getItem(KEY))
  if (kept?.yards) S = { ...fresh(), ...kept }
} catch { /* Some browsers keep nothing for a page opened from a file. It then starts anew. */ }
if (S.rec.stage === 'on') S.rec.stage = 'idle'
if (S.ring.line >= 0 && !S.ring.sent) S.ring.line = -1
const save = () => { if (film) return; try { localStorage.setItem(KEY, JSON.stringify(S)) } catch { /* as above */ } }

/* --- words --- */
const h = (x) => String(x ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
const t = (en) => WORDS[S.lang]?.[en] ?? en
const full = (id) => (id === 'meera' ? S.name || 'Meera' : PEOPLE[id][0])
const short = (id) => (id === 'meera' ? S.name || 'Meera' : PEOPLE[id][1])
const who = (id, mine = 'You') => (id === S.me ? mine : full(id))
const list = (all) => (all.length < 2 ? all.join('') : `${all.slice(0, -1).join(', ')} and ${all.at(-1)}`)
const likeWord = (x) => (x === 'Radio' ? 'the radio' : x.toLowerCase())
const now = () => T0 + S.tick * 60000
const clock = (at) => new Date(at).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true })
const dayOf = (at) => { const d = new Date(at); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() }
function day(at) {
  const apart = Math.round((dayOf(now()) - dayOf(at)) / 864e5)
  return apart === 0 ? 'Today' : apart === 1 ? 'Yesterday' : new Date(at).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })
}
const when = (at) => `${day(at)}, ${clock(at)}`

/* --- who may see what --- */
const myYards = (id = S.me) => Object.keys(S.yards).filter((g) => S.yards[g].members.includes(id))
const may = (it, id = S.me) => S.yards[it.g]?.members.includes(id) && (!it.only || it.only.includes(id) || it.by === id)
const near = (id = S.me) => [...new Set(myYards(id).flatMap((g) => S.yards[g].members))].filter((p) => p !== id)
const common = (a, b) => myYards(a).filter((g) => S.yards[g].members.includes(b))
const likesOf = (id) => (id === 'meera' && !S.showLikes && S.me !== 'meera' ? [] : S.likes[id])
const shared = (a, b) => likesOf(a).filter((x) => likesOf(b).some((y) => y.toLowerCase() === x.toLowerCase()))
const items = (g, id = S.me) => S.items.filter((it) => it.g === g && may(it, id)).sort((a, b) => b.at - a.at)
const isNew = (it) => it.kind === 'moment' && it.by !== S.me && !(S.seen[S.me] ?? []).includes(it.id) && T0 - it.at < 2 * 864e5
const piles = () => myYards().map((g) => ({ g, all: items(g).filter(isNew) })).filter((p) => p.all.length)
const snapFor = () => myYards().filter((g) => SNAPS[g] && SNAPS[g][0] !== S.me && !(S.snap[S.me] ?? []).includes(g))
function fixPlace() {
  if (!S.yards[S.g]?.members.includes(S.me)) S.g = myYards()[0]
  if (!near().includes(S.who)) S.who = near()[0]
}

/* --- plants --- */
const stageOf = (y) => Math.min(4, REACH.findLastIndex((r) => y.points >= r))
function shot(y, vit = y.vit) {
  const n = stageOf(y)
  return `${y.species}-${n}${n && (vit === 'quiet' || vit === 'sleeping') ? `-${vit}` : ''}`
}
/** `key` names the place on the screen: when its picture changes, the new one fades in over the old. */
const plant = (key, src) => `<span class="plant" data-plant="${key}" data-src="${src}"></span>`
const mini = (src, style = '') => `<span class="mini" style="${style}"><span class="plant"><img src="${pic(src)}" alt="" loading="lazy"></span></span>`
const FRESH = { active: 'Fresh', quiet: 'A little quiet', sleeping: 'Resting' }
const LATELY = {
  active: '',
  quiet: 'A little quiet lately.',
  sleeping: 'Resting. Time for a little moment together?',
}
const last = {}
function dressPlants() {
  for (const box of $$('[data-plant]')) {
    const { plant: key, src } = box.dataset
    const at = `${seat}${key}`
    const before = last[at]
    box.innerHTML = (before && before !== src ? `<img src="${pic(before)}" alt="">` : '') + `<img src="${pic(src)}" alt=""${before && before !== src ? ' class="new"' : ''}>`
    if (before && before !== src) setTimeout(() => box.children.length > 1 && box.firstChild.remove(), 1700)
    last[at] = src
  }
}

/** Something people did together. Growth only ever goes up; dry leaves come back step by step. */
function contribute(g, points) {
  const y = S.yards[g]
  const was = stageOf(y)
  y.points = Math.min(REACH[5] - 1, y.points + (y.points < 35 ? points * 3 : points))
  if (y.vit === 'sleeping') y.vit = 'quiet'
  else if (y.vit === 'quiet') { y.good = (y.good ?? 0) + 1; if (y.good > 1) { y.vit = 'active'; y.good = 0 } }
  const n = stageOf(y)
  if (n > was) {
    add({ g, kind: 'stage', stage: n })
    later(1300, () => pop(`<b>The ${SPECIES[y.species].name} in ${h(y.name)} grew.</b><small>${STAGES[n]}: ${SPECIES[y.species].grows[n].toLowerCase()}</small>`, 'leaf'))
  }
  S.rain = g
}
function add(it) {
  S.tick += 1
  const made = { id: `n${S.tick}${it.kind[0]}`, at: now(), love: [], laugh: [], replies: [], ...it }
  S.items.push(made)
  return made
}

/* --- time passing, voices, notes --- */
/* One clock for everything that takes time, so that the story can be paused, sped up or skipped. */
let vt = 0
let rate = 1
let held = false
let lastTick = performance.now()
let timers = []
const later = (ms, fn) => { timers.push({ due: vt + ms, fn, seat }) }
setInterval(() => {
  const t1 = performance.now()
  const gone = Math.min(t1 - lastTick, 1200)
  lastTick = t1
  if (held) return
  vt += gone * rate
  for (const x of timers.filter((y) => y.due <= vt).sort((p, q) => p.due - q.due)) { if (!timers.includes(x)) continue; timers = timers.filter((y) => y !== x); inSeat(x.seat, x.fn) }
}, 30)
function hush() { timers = []; stopPlaying(); clearInterval(recording) }
const noteOff = []
function pop(html, face) {
  const mark = PEOPLE[face] ? `<img class="face" src="${pic(`face-${face}`)}" alt="">` : face ? `<span class="tile" style="width:36px;height:36px">${i(face)}</span>` : ''
  if (rate > 8) return
  const box = $('#note')
  box.innerHTML = `<div class="pop">${mark}<div>${html}</div></div>`
  clearTimeout(noteOff[seat])
  noteOff[seat] = setTimeout(() => (box.innerHTML = ''), film ? 3400 : 4600)
}
const i = (name) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name] ?? ''}</svg>`

const VOICE = {}
let playing = null
/** A pretend player: it runs for the length shown. If this device has its own offline voice
 *  for the language, that voice reads the words. Nothing is recorded and nothing is sent. */
function player(id, text, lang, secs, label) {
  VOICE[id] = { text, lang, secs }
  const bars = Array.from({ length: 34 }, (_, n) => `<i style="--h:${24 + Math.round(70 * Math.abs(Math.sin(n * 1.7 + id.length) * Math.cos(n * 0.6)))}"></i>`).join('')
  const on = playing?.id === id
  return `<div class="player" data-player="${id}"><button id="play-${id}" data-do="play|${id}" aria-label="${on ? 'Pause' : 'Play'} ${h(label)}">${on ? '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M8.500 6v12M15.500 6v12" stroke-width="3"/></svg>' : i('play')}</button><div class="wave" aria-hidden="true">${bars}</div><time>${mmss(secs)}</time></div>`
}
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
function stopPlaying() {
  if (!playing) return
  clearInterval(playing.timer)
  const { id, seat: on } = playing
  playing = null
  try { speechSynthesis.cancel() } catch { /* no voices here */ }
  inSeat(on, () => paint(id, 0))
}
function paint(id, part) {
  const box = $(`[data-player="${id}"]`)
  if (!box) return
  const { secs } = VOICE[id]
  $$('.wave i', box).forEach((bar, n, all) => bar.classList.toggle('on', n / all.length < part))
  $('time', box).textContent = mmss(part ? secs * (1 - part) : secs)
  const on = playing?.id === id
  const button = $('button', box)
  button.setAttribute('aria-label', button.getAttribute('aria-label').replace(/^\w+/, on ? 'Pause' : 'Play'))
  button.innerHTML = on ? '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M8.500 6v12M15.500 6v12" stroke-width="3"/></svg>' : i('play')
}
function play(id) {
  const same = playing?.id === id
  stopPlaying()
  if (same) return
  const { text, lang, secs } = VOICE[id]
  const began = vt
  const mine = seat
  playing = { id, seat }
  playing.timer = setInterval(() => {
    const part = (vt - began) / 1000 / secs
    if (part >= 1) stopPlaying()
    else inSeat(mine, () => paint(id, part))
  }, 120)
  paint(id, 0.001)
  if (!S.sound || rate > 1.3) return
  try {
    const voice = speechSynthesis.getVoices().find((v) => v.localService && v.lang.toLowerCase().startsWith(lang))
    if (voice) {
      const speech = new SpeechSynthesisUtterance(text)
      speech.voice = voice
      speech.lang = voice.lang
      speech.rate = 0.92
      speechSynthesis.speak(speech)
    }
  } catch { /* It stays a silent player. */ }
}
const length = (text) => Math.max(5, Math.min(48, Math.round(text.length / 9)))

let recording
/** The pretend recorder: the clock is real, the sound is not, and no microphone is asked for. */
function record(tickTo, done) {
  clearInterval(recording)
  const began = vt
  const mine = seat
  recording = setInterval(() => inSeat(mine, () => {
    if (held) return
    const secs = (vt - began) / 1000
    tickTo(secs)
    const clockAt = $('.clock')
    if (clockAt) clockAt.textContent = mmss(secs)
    $$('.live i').forEach((bar, n) => (bar.style.height = `${14 + 80 * Math.abs(Math.sin(Date.now() / 170 + n * 0.9) * Math.cos(Date.now() / 460 + n * 0.35))}%`))
    if (secs >= 90) done()
  }), 110)
}
const liveBars = `<div class="live" aria-hidden="true">${'<i></i>'.repeat(26)}</div>`

/* --- going places --- */
function go(at, more = {}, { keep = false } = {}) {
  hushSmall()
  if (!keep && S.at !== at) S.trail = [...S.trail.slice(-30), { at: S.at, g: S.g, open: S.open }]
  Object.assign(S, more, { at })
  const n = STEPS.findIndex(([id]) => id === at)
  // Going on to the next step by a button on the screen counts as Continue. Anything else is a detour.
  if (S.guided && n === S.step + 1) S.step = n
  S.best = Math.max(S.best, S.step)
  fixPlace()
  draw(true)
}
/** Leaving a screen ends its sounds, but not the answers people are still "typing". */
function hushSmall() {
  if (playing?.seat === seat) stopPlaying()
  if (S.rec.stage === 'on') { clearInterval(recording); S.rec.stage = 'idle' }
  if (S.at === 'call') S.ringing = false
}
function back() {
  const to = S.trail.pop()
  if (!to) return go('landing', {}, { keep: true })
  go(to.at, { g: to.g, open: to.open }, { keep: true })
}
function begin(n) {
  // Each part of the story starts with Meera, except where a screen says otherwise.
  if (!(STEPS[n][0] === 'respond' && S.talk)) S.me = 'meera'
  const at = STEPS[n][0]
  S.step = n
  const more = { open: '' }
  if (at === 'yard' && !S.trail.some((x) => x.at === 'yard')) more.g = S.made ? 'mine' : S.target
  if (['quest', 'journal', 'record', 'connect', 'match'].includes(at) && S.guided) more.g = 'family'
  if (at === 'details') more.peek = ''
  go(at, more)
}
const onStep = () => STEPS[S.step][0] === S.at
/** What still has to happen before the walkthrough goes on, or nothing. */
function missing() {
  if (film) return ''
  if (S.at === 'interests' && !S.likes.meera.length) return 'Choose at least one thing you enjoy.'
  if (S.at === 'start' && !S.made && !S.joined) return S.way === 'create' ? 'Give the courtyard a name and create it.' : 'Create or join a courtyard first.'
  if (S.at === 'respond' && S.talk && S.talk.state !== 'answered') return 'Answer first, to see how it comes back.'
  return ''
}

/* --- drawing --- */
const screenNow = []
const drawn = []
let mirroring = false
/** The other phone follows, but is only touched where something on it really changed. */
function mirror() {
  if (!film || mirroring) return
  mirroring = true
  inSeat(1 - seat, () => draw())
  mirroring = false
  S.rain = ''
}
function draw(moved = false) {
  save()
  const main = $('#main')
  const active = document.activeElement
  const [focus, from, to] = [active?.id, active?.selectionStart, active?.selectionEnd]
  const scroll = main.scrollTop
  const bodyScroll = $('.yard-body')?.scrollTop
  const html = (SCREENS[S.at] ?? STORY_SCREENS[S.at])()
  if (!film) document.documentElement.lang = S.lang
  main.lang = S.lang
  document.body.classList.toggle('bare', S.at === 'landing' || !!film)
  if (!film || moved || drawn[seat] !== S.me + html) {
    main.classList.remove('arrived')
    main.innerHTML = html
    if (moved || screenNow[seat] !== S.at) { void main.offsetWidth; main.classList.add('arrived') }
    drawn[seat] = S.me + html
    $('#top').innerHTML = S.at === 'landing' ? '' : topBar()
    if (!film) $('#rail').innerHTML = S.at === 'landing' ? '' : rail()
    $('#foot').innerHTML = S.at === 'landing' ? '' : foot()
    dressPlants()
  }
  if (S.rain && $(`[data-rain="${S.rain}"]`)) {
    const drops = Array.from({ length: 6 }, (_, n) => `<i style="left:${34 + n * 6}%;animation-delay:${n * 0.14}s"></i>`).join('')
    $(`[data-rain="${S.rain}"]`).insertAdjacentHTML('beforeend', `<span class="rain" aria-hidden="true">${drops}</span>`)
    if (!film) S.rain = ''
  }
  if (playing?.seat === seat) paint(playing.id, 0.01)
  const same = screenNow[seat] === S.at && !moved
  screenNow[seat] = S.at
  main.scrollTop = same ? scroll : 0
  if (same && bodyScroll) $('.yard-body').scrollTop = bodyScroll
  if (film) return mirror()
  if (moved) {
    const head = $('h1', main)
    if (head) { head.tabIndex = -1; head.focus({ preventScroll: true }) }
    if (location.hash.slice(1) !== S.at) { try { history.pushState(null, '', `#${S.at}`) } catch { /* fine without */ } }
    document.title = `${STEPS.find(([id]) => id === S.at)?.[1] ?? { landing: 'Experience Koodu', explore: 'Explore', home: 'Home' }[S.at] ?? 'Koodu'} · Koodu walkthrough`
  } else if (focus) {
    const el = document.getElementById(focus)
    if (el && el !== document.activeElement) { el.focus({ preventScroll: true }); try { if (from != null) el.setSelectionRange(from, to) } catch { /* not a text box */ } }
  }
}
const MARK = '<svg viewBox="0 0 64 64" fill="none" aria-hidden="true"><path d="M32 38C20 37 14 27 16 11c11 1 17 9 16 27z" fill="#cfe8a6"/><path d="M32 38c12-1 18-11 16-27-11 1-17 9-16 27z" fill="#cfe8a6" opacity=".62"/><path d="M5 35c5 13 12 15 18 9s12-6 18 0 13 4 18-9M8 46c8 7 13 5 18 0s8-5 12 0 10 7 18 0M17 55c10 4 20 4 30 0" stroke="#ee9468" stroke-width="4.2" stroke-linecap="round"/></svg>'
const NAV = [['home', 'Home', 'pot'], ['moments', 'Moments', 'cam'], ['memories', 'Memories', 'book'], ['profile', 'You', 'you']]
const UNDER = { yard: 'home', courtyards: 'home', journal: 'home', quest: 'home', details: 'home', vitality: 'home', record: 'memories', games: 'home', call: 'home', wrap: 'memories', match: 'home', connect: 'home', respond: 'home' }
const early = () => ['welcome', 'language', 'interests', 'start', 'plant', 'signin'].includes(S.at)
function topBar() {
  const here = UNDER[S.at] ?? S.at
  return `<button class="persona small g" id="demo-open" data-do="tools" aria-haspopup="dialog"><img class="face" src="${pic(`face-${S.me}`)}" alt=""><span>Viewing as ${h(short(S.me))}</span>${i('go')}</button>
    ${early() ? '' : `<nav class="nav g" aria-label="App">${NAV.map(([id, word, icon]) => `<button data-do="go|${id}" ${here === id ? 'aria-current="page"' : ''}>${i(icon)}${t(word)}</button>`).join('')}</nav>`}
    <span class="tag" style="margin-left:auto">Sample data</span>`
}
const peopleTools = () => Object.entries(PERSONAS).map(([id, does]) => `<button data-do="as|${id}" aria-pressed="${S.me === id}" title="${does}"><img class="face" src="${pic(`face-${id}`)}" alt=""><span>${h(short(id))}</span></button>`).join('')
const jumps = () => STEPS.map(([id, word], n) => `<button data-do="jump|${n}" ${S.at === id ? 'aria-current="step"' : ''}><span class="n">${n + 1}</span>${word}</button>`).join('')
function rail() {
  return `<button class="brand" data-do="landing" aria-label="Koodu, back to the demo’s first page">${MARK}Koodu</button>
    <h2>Demo tool: see it as</h2><div class="people">${peopleTools()}</div>
    <h2>Every screen</h2><nav class="jump" aria-label="Jump to a screen">${jumps()}</nav>
    <div class="foot"><button class="txt" data-do="explore">Explore</button><button class="txt" data-do="ask-reset">Reset demo</button></div>`
}
function foot() {
  if (STORY_SCREENS[S.at]) return ''
  if (!S.guided) {
    const here = UNDER[S.at] ?? S.at
    return early() || S.at === 'explore' ? '' : `<nav class="dock" aria-label="App">${NAV.map(([id, word, icon]) => `<button data-do="go|${id}" ${here === id ? 'aria-current="page"' : ''}>${i(icon)}${t(word)}</button>`).join('')}</nav>`
  }
  const inside = onStep()
  const wait = missing()
  const end = S.step === STEPS.length - 1
  return `<div class="guide"><span class="bar"><i style="width:${((S.step + 1) / STEPS.length) * 100}%"></i></span>
    <button class="bt q" id="guide-back" data-do="guide-back">${t('Back')}</button>
    <div class="where"><b>${inside ? STEPS[S.step][1] : `Back to ${STEPS[S.step][1].toLowerCase()}`}</b>${inside && OPTIONAL.includes(S.at) && wait ? '<button class="txt" data-do="skip">Skip this step</button>' : `${S.step + 1} of ${STEPS.length}`}</div>
    <button class="bt" id="guide-next" data-do="next" ${wait && inside ? 'aria-disabled="true"' : ''}>${!inside ? 'Return' : end ? 'Finish' : t('Continue')}</button></div>`
}

/* --- dialogs --- */
function show(name, arg) {
  dlg = { name, arg }
  const box = $('#dlg')
  box.innerHTML = DIALOGS[name](arg)
  dressPlants()
  if (film) {
    const was = document.activeElement
    if (!box.open) box.show()
    const on = stageEl().getBoundingClientRect()
    Object.assign(box.style, { position: 'fixed', margin: '0', left: `${on.left + 10}px`, width: `${on.width - 20}px`, top: 'auto', bottom: `${innerHeight - on.bottom + 10}px`, maxHeight: `${on.height - 60}px` })
    stageEl().classList.add('dim')
    was?.focus?.()
  } else if (!box.open) box.showModal()
  else $('button, input', box)?.focus()
}
const redraw = () => { if (dlg) { const box = $('#dlg'); const y = box.scrollTop; const id = document.activeElement?.id; box.innerHTML = DIALOGS[dlg.name](dlg.arg); box.scrollTop = y; if (id) document.getElementById(id)?.focus() } }
function hide() {
  const was = dlg
  dlg = null
  stopPlaying()
  if ($('#dlg').open) $('#dlg').close()
  $('#dlg').removeAttribute('style')
  document.querySelectorAll('.dim').forEach((el) => el.classList.remove('dim'))
  if (was && was.name !== 'snap') draw()
  if (was?.name === 'snap') { S.snap[S.me] = [...(S.snap[S.me] ?? []), was.arg]; draw(); pop('The snap is gone.', 'lock') }
}
const dlgTop = (title) => `<div class="dlg-top"><h2 id="dlg-h">${title}</h2><button class="rnd" data-do="hide" aria-label="Close">${i('x')}</button></div>`

/* --- what buttons do --- */
/** Somebody in the courtyard answers a little later, as people do. Sample words only. */
function answerLater(it, kind, from) {
  if (film) return // in the story, the other phone answers
  const others = (it.only ? [...it.only, it.by] : S.yards[it.g].members).filter((p) => p !== S.me && p !== from)
  if (!others.length) return
  const one = others[S.tick % others.length]
  const two = others[(S.tick + 1) % others.length]
  later(900, () => { it.typing = one; draw(); redraw() })
  later(2600, () => {
    delete it.typing
    it.replies.push([one, BACK[kind][S.tick % BACK[kind].length]])
    if (!it.love.includes(two)) it.love.push(two)
    if (kind === 'moment' && others.length > 2) it.laugh.push(others[(S.tick + 2) % others.length])
    draw(); redraw()
    if (S.notify.replies) pop(`<b>${h(full(one))} replied</b><small>${h(S.yards[it.g].name)} · a sample reply</small>`, one)
  })
}
const sayBox = (id) => $(`dialog[open] #say-${id}`) ?? $(`#say-${id}`)
/** A phone on a laptop, or the whole window. Remembered apart from the story, so a reset keeps it. */
let phone = true
try { phone = localStorage.getItem(`${KEY}_wide`) !== '1' } catch { /* as above */ }
function shape() { document.body.classList.toggle('framed', phone); $('#shape').textContent = phone ? 'Full width' : 'Show it in a phone' }
const DO = {
  shape() { phone = !phone; try { localStorage.setItem(`${KEY}_wide`, phone ? '0' : '1') } catch { /* as above */ } shape(); draw() },
  landing: () => go('landing', { guided: false }),
  explore: () => { S.guided = false; S.me = 'meera'; go('explore') },
  play() { hush(); S = { ...fresh(), guided: true, sound: S.sound }; for (const k in last) delete last[k]; go('welcome') },
  resume: () => { S.guided = true; go(STEPS[S.step][0]) },
  'ask-reset': () => show('reset'),
  reset() { hide(); hush(); const lang = 'en'; S = { ...fresh(), lang }; for (const k in last) delete last[k]; go('landing'); pop('The demo is back at the beginning.', 'flip') },
  tools: () => show('tools'),
  hide,
  go: (at) => { hide(); go(at) },
  back,
  jump: (n) => { hide(); begin(+n) },
  next() {
    if (!onStep()) return go(STEPS[S.step][0])
    const wait = missing()
    if (wait) return pop(wait, 'info')
    if (S.at === 'end') return DO.landing()
    if (S.step === STEPS.length - 1) return go('end')
    begin(S.step + 1)
  },
  skip: () => begin(S.step + 1),
  'guide-back'() {
    if (!onStep()) return go(STEPS[S.step][0])
    if (!S.step) return DO.landing()
    begin(S.step - 1)
  },
  as(id) {
    hide(); hushSmall()
    S.me = id
    S.rec = { ...fresh().rec }
    S.shoot = null
    S.open = ''
    fixPlace()
    const stay = ['home', 'courtyards', 'moments', 'memories', 'journal', 'yard', 'match', 'connect', 'respond', 'record', 'quest', 'wrap', 'details', 'profile'].includes(S.at)
    if (stay) draw(true)
    else go('home')
    pop(`<b>Now you see what ${h(short(id))} sees.</b><small>${PERSONAS[id] ?? 'A demo tool. In the app, nobody can do this.'}</small>`, id)
  },
  sound() { S.sound = !S.sound; if (!S.sound) stopPlaying(); draw(); redraw() },

  /* beginning */
  started: () => (S.guided ? begin(1) : go('language')),
  invited: () => go('start', { way: 'join' }),
  demo: () => { S.guided = false; S.me = 'meera'; go('home') },
  signin: () => go('signin'),
  'sign-as': (id) => { S.guided = false; S.me = id; go('home'); pop(`Welcome back, ${h(short(id))}.`, id) },
  lang(code) { S.lang = code; draw() },
  onward: (at) => (S.guided ? DO.next() : missing() ? pop(missing(), 'info') : go(at)),
  like(x) { const mine = S.likes[S.me]; S.likes[S.me] = mine.includes(x) ? mine.filter((y) => y !== x) : [...mine, x]; S.topic = 0; draw() },
  'like-own'() {
    const x = S.custom.trim().replace(/\s+/g, ' ').slice(0, 24)
    if (!x) return pop('Write what you enjoy first.', 'pen')
    const word = x[0].toUpperCase() + x.slice(1)
    if (!S.likes[S.me].some((y) => y.toLowerCase() === word.toLowerCase())) S.likes[S.me].push(word)
    S.custom = ''
    draw()
  },
  way(x) { S.way = x; draw(true) },
  type(x) { S.draft.type = x; draw() },
  'draft-like'(x) { const all = S.draft.likes; S.draft.likes = all.includes(x) ? all.filter((y) => y !== x) : [...all, x]; draw() },
  'draft-name'(x) { S.draft.name = x; draw() },
  create() {
    const name = S.draft.name.trim().replace(/\s+/g, ' ')
    if (!name) { pop('Give the courtyard a name first.', 'pen'); return $('#yard-name')?.focus() }
    if (S.made) { S.yards.mine.name = name; S.yards.mine.type = S.draft.type.split(' /')[0] } else {
      S.yards.mine = { name, type: S.draft.type.split(' /')[0], about: 'Just begun.', species: 'peperomia', points: 0, vit: 'active', members: ['meera'], likes: S.draft.likes }
      add({ g: 'mine', kind: 'began', by: 'meera' })
    }
    Object.assign(S, { me: 'meera', made: true, target: 'mine', g: 'mine', pickedPlant: '' })
    draw(true)
    pop(`<b>${h(name)} is ready.</b>`, 'pot')
  },
  invite: () => show('invite'),
  'invite-one'(id) {
    if (film && id === 'thatha') { S.asked = id; draw(); redraw(); return }
    if (!S.yards.mine.members.includes(id)) {
      S.yards.mine.members.push(id)
      add({ g: 'mine', kind: 'joined', by: id })
      pop(`<b>${h(full(id))} joined ${h(S.yards.mine.name)}.</b>`, id)
    }
    draw(); redraw()
  },
  join() {
    if (!S.yards.family.members.includes('rohit')) S.yards.family.members.push('rohit')
    add({ g: 'family', kind: 'joined', by: 'rohit' })
    Object.assign(S, { joined: true, target: 'family', g: 'family', pickedPlant: 'keep' })
    draw(true)
    pop('<b>Rohit is in Namma Veedu.</b>', 'rohit')
  },
  decline() { S.way = ''; draw(true); pop('Nobody is told.', 'lock') },
  species(k) { S.pickedPlant = k; if (k !== 'keep') S.yards[S.target].species = k; else S.yards[S.target].species = YARDS[S.target]?.species ?? S.yards[S.target].species; draw() },
  surprise() { const all = Object.keys(SPECIES).filter((k) => k !== S.yards[S.target].species); const k = all[(S.tick++ * 3 + 2) % all.length]; DO.species(k); pop(`<b>${SPECIES[k].name}</b><small>${SPECIES[k].why}</small>`, 'leaf') },
  target(g) { S.target = g; S.pickedPlant = ''; draw() },
  yard: (g) => { hide(); go('yard', { g }) },
  yards: () => show('yards'),
  journal: (g) => go('journal', { g: g || S.g, kind: 'all', open: '' }),
  quest: (g) => go('quest', { g: g || S.g }),

  /* talking */
  person(id) { S.who = id; S.topic = 0; draw() },
  connect: (id) => go('connect', { who: id || S.who, topic: 0 }),
  topic() { S.topic += 1; S.shown.follow = false; draw() },
  follow() { S.shown.follow = !S.shown.follow; draw() },
  keep() {
    const x = topicNow()
    if (!S.saved.some((s) => s.ask === x.ask)) S.saved.push({ ...x, me: S.me, who: S.who })
    draw(); pop('Saved, just for you.', 'save')
  },
  unkeep(n) { S.saved.splice(+n, 1); draw() },
  'use-kept'(n) { const x = S.saved[+n]; S.saved.splice(+n, 1); startTalk(x, true) },
  start: () => startTalk(topicNow(), true),
  share: () => startTalk(topicNow(), false),
  'see-other'() { S.me = S.talk.who; S.talk.state = 'reading'; fixPlace(); draw(true) },
  'answer-by'(x) { S.answerBy = x; S.rec = { ...fresh().rec }; draw() },
  'answer-sample'() { S.answer = ANSWERS[S.talk.like] ?? 'Sit down. This one takes a cup of coffee.'; draw() },
  'answer-rec'() {
    if (S.rec.stage === 'on') { clearInterval(recording); S.rec.stage = 'heard'; S.answer = ANSWERS[S.talk.like] ?? 'Sit down. This one takes a cup of coffee.'; return draw() }
    S.rec = { ...fresh().rec, stage: 'on' }
    draw()
    record((s) => (S.rec.secs = s), DO['answer-rec'])
  },
  'answer-send'() {
    const words = S.answer.trim()
    if (!words) return pop(S.answerBy === 'text' ? 'Write an answer first.' : 'Record an answer first.', 'info')
    const talk = S.talk
    talk.reply = { by: talk.who, text: words, voice: S.answerBy === 'voice' ? length(words) : 0, at: now() }
    talk.state = 'sent'
    if (talk.item) { const it = S.items.find((x) => x.id === talk.item); it.replies.push([talk.who, words, talk.reply.voice]); contribute(it.g, 2) }
    S.answer = ''; S.rec = { ...fresh().rec }
    draw(true)
  },
  'see-back'() {
    const { by, who: other } = S.talk
    S.me = by; S.talk.state = 'answered'
    fixPlace(); draw(true)
    if (S.notify.replies) pop(`<b>${h(full(other))} answered you</b><small>${S.talk.item ? h(S.yards[S.talk.g].name) : 'Just the two of you'}</small>`, other)
  },
  'talk-back'() {
    const words = ($('#talk-back')?.value ?? '').trim()
    if (!words) return $('#talk-back')?.focus()
    S.talk.after = [...(S.talk.after ?? []), words]
    if (S.talk.item) S.items.find((x) => x.id === S.talk.item).replies.push([S.me, words])
    draw()
  },
  'new-talk': () => { S.talk = null; S.answer = ''; S.me = 'meera'; go('connect', { who: 'thatha', topic: 0 }) },
  item: (id) => { hide(); go('item', { open: id }) },

  /* quests */
  'quest-year'(y) { S.guess = y; draw() },
  'quest-done'(how) {
    const g = S.g
    if (S.done[g]) return
    if (how === 'guess' && !S.guess) return pop('Pick a year first.', 'info')
    S.done[g] = how
    contribute(g, 6)
    draw(true)
    pop(`<b>That counts for today.</b>`, 'leaf')
  },
  'quest-record': () => { S.rec = { ...fresh().rec, for: S.g }; go('record') },
  'quest-photo': () => { S.shoot = { at: 'finder', n: 0, text: '', voice: 0, to: [S.g], kind: 'moment', for: S.g }; go('moments') },
  tell() {
    S.told[S.g] = true
    add({ g: S.g, kind: 'quest', by: S.me, text: QUESTS[S.g].title, note: '' })
    draw(); pop('It’s in the journal now.', 'chk')
  },

  /* moments */
  camera: () => { S.shoot = { at: 'finder', n: film ? 0 : S.tick % SCENES.length, text: '', voice: 0, to: [], kind: 'moment' }; S.at === 'moments' ? draw(true) : go('moments') },
  scene(by) { S.shoot.n = (S.shoot.n + +by + SCENES.length) % SCENES.length; draw() },
  snapit() { S.shoot.at = 'look'; draw(true) },
  again() { S.shoot.at = 'finder'; draw(true) },
  'shoot-off'() { S.shoot = null; clearInterval(recording); draw(true) },
  kindof(x) { S.shoot.kind = x; if (x === 'snap') S.shoot.to = S.shoot.to.slice(0, 1); draw() },
  'cap-voice'() {
    if (S.rec.stage === 'on') { clearInterval(recording); S.shoot.voice = Math.max(1, Math.round(S.rec.secs)); S.rec = { ...fresh().rec }; return draw() }
    S.rec = { ...fresh().rec, stage: 'on' }; draw()
    record((s) => (S.rec.secs = s), DO['cap-voice'])
  },
  'cap-off'() { S.shoot.voice = 0; draw() },
  pickers() { if (S.rec.stage === 'on') DO['cap-voice'](); S.shoot.at = 'who'; draw(true) },
  to(g) { const s = S.shoot; s.to = s.kind === 'snap' ? [g] : s.to.includes(g) ? s.to.filter((x) => x !== g) : [...s.to, g]; draw() },
  'send-moment'() {
    const s = S.shoot
    if (!s.to.length) return pop('Choose who sees it first.', 'users')
    s.at = 'sent'
    if (s.kind === 'moment') {
      const made = s.to.map((g) => add({ g, kind: 'moment', by: S.me, photo: SCENES[s.n], text: s.text.trim(), voice: s.voice }))
      s.to.forEach((g) => contribute(g, 3))
      if (s.for && !S.done[s.for]) S.done[s.for] = 'moment'
      answerLater(made[0], 'moment')
      s.id = made[0].id
    } else s.to.forEach((g) => contribute(g, 1))
    draw(true)
  },
  pile: (g) => { const all = items(g).filter(isNew).map((x) => x.id); show('viewer', { ids: all, n: 0 }); DO.saw() },
  saw() { const id = dlg?.arg.ids[dlg.arg.n]; if (id) S.seen[S.me] = [...new Set([...(S.seen[S.me] ?? []), id])]; save() },
  photo: (id) => { show('viewer', { ids: [id], n: 0 }); DO.saw() },
  turn(by) { const a = dlg.arg; const n = a.n + +by; if (n < 0) return; if (n >= a.ids.length) { hide(); return draw() } a.n = n; DO.saw(); redraw() },
  snap: (g) => show('snap', g),

  react(id, how) { const it = S.items.find((x) => x.id === id); it[how] = it[how].includes(S.me) ? it[how].filter((p) => p !== S.me) : [...it[how], S.me]; draw(); redraw() },
  replying(id) { S.shown.reply = S.shown.reply === id ? '' : id; draw(); redraw(); if (!film) sayBox(id)?.focus() },
  reply(id) {
    const box = sayBox(id); const words = box.value.trim()
    if (!words) return box.focus()
    const it = S.items.find((x) => x.id === id)
    it.replies.push([S.me, words])
    S.shown.reply = ''
    contribute(it.g, 1); S.rain = ''
    draw(); redraw()
    answerLater(it, it.kind === 'moment' ? 'moment' : 'talk', S.me)
  },
  english(id) { S.shown[id] = !S.shown[id]; draw() },
  script(id) { S.shown[`s${id}`] = !S.shown[`s${id}`]; draw() },
  kind(x) { S.kind = x; draw() },
  tab(x) { S.tab = x; draw() },
  sub(x) { S.sub = x; draw() },
  finding() { S.finding = !S.finding; S.find = ''; draw(); $('#find')?.focus() },
  'tell-story': () => { S.rec = { ...fresh().rec }; go('record') },

  /* recording */
  mode(x) { clearInterval(recording); S.rec = { ...fresh().rec, mode: x, for: S.rec.for, lang: S.rec.lang, stage: x === 'text' ? 'edit' : 'idle' }; draw() },
  'rec-lang'(x) { S.rec.lang = x; if (S.rec.stage === 'edit' && S.rec.mode === 'voice') fillWords(); draw() },
  rec() {
    if (S.rec.stage === 'on') {
      clearInterval(recording)
      S.rec.secs = Math.max(1, Math.round(S.rec.secs))
      S.rec.stage = 'writing'
      draw()
      return later(1100, () => { if (S.rec.stage === 'writing') { S.rec.stage = 'edit'; fillWords(); draw() } })
    }
    Object.assign(S.rec, { stage: 'on', secs: 0 })
    draw()
    record((s) => (S.rec.secs = s), DO.rec)
  },
  'rec-again'() { Object.assign(S.rec, { stage: 'idle', secs: 0, text: '', title: '' }); draw() },
  'rec-to'(x) { S.rec.to = x; draw() },
  'rec-yard'(g) { S.g = g; S.rec.people = []; draw() },
  'rec-person'(p) { const all = S.rec.people; S.rec.people = all.includes(p) ? all.filter((x) => x !== p) : [...all, p]; draw() },
  'rec-share'() {
    const r = S.rec
    if (!r.text.trim()) { pop('There are no words yet.', 'pen'); return $('#rec-text')?.focus() }
    if (r.to === 'people' && !r.people.length) return pop('Choose at least one person.', 'users')
    const words = script()
    const same = r.text.trim() === words[1]
    const it = add({ g: S.g, kind: 'memory', by: S.me, voice: r.mode === 'voice' ? r.secs : 0, lang: r.lang || recLang(), title: r.title.trim() || r.text.trim().split(/\s+/).slice(0, 4).join(' '), text: r.text.trim(), en: same ? words[2] : undefined, title_en: same ? words[3] : undefined })
    if (r.to === 'me') it.only = [S.me]
    if (r.to === 'people') it.only = [...r.people]
    r.stage = 'shared'; r.id = it.id
    if (r.to === 'yard') contribute(S.g, 5)
    if (r.for && !S.done[r.for]) S.done[r.for] = 'memory'
    if (r.to !== 'me') answerLater(it, 'memory')
    draw(true)
  },

  /* plants */
  peek(k) { S.peek = k; S.stageAt = -1; draw() },
  stage(n) { S.stageAt = S.stageAt === +n ? -1 : +n; draw() },
  vit(x) {
    S.vit = x; S.back = 0; draw()
    if (x === 'back') { later(2200, () => S.vit === 'back' && S.at === 'vitality' && S.back === 0 && DO['good-day']()); }
  },
  'good-day'() { S.back = Math.min(2, S.back + 1); S.rain = 'vit'; draw() },

  /* games */
  clue() { S.game.clues = Math.min(3, S.game.clues + 1); draw() },
  guess() { if (!S.game.guess.trim()) { pop('Write a guess first.', 'pen'); return $('#guess')?.focus() } S.game.sent = true; draw() },
  reveal() { S.game.open = true; S.game.clues = 3; contribute('family', 2); S.rain = ''; draw() },
  'game-share'() {
    const right = THROW.right.test(S.game.guess)
    S.game.shared = add({ g: 'family', kind: 'game', by: S.me, names: [S.me, 'arjun', 'karthik', 'ananya'], text: `The photo was ${THROW.answer}. ${list([...(right ? [short(S.me)] : []), 'Ananya'])} guessed it.` }).id
    draw(); pop('The result is in the family journal.', 'chk')
  },
  'game-again'() { S.game = fresh().game; draw() },
  small(x) { S.small = S.small === x ? '' : x; S.smallPick = -1; draw() },
  'small-pick'(n) { S.smallPick = +n; draw() },

  /* the call */
  'ring-who'(x) { S.ring = { ...S.ring, who: x, line: -1, sent: false, ok: '' }; draw() },
  'ring-lang'(x) { S.ring.lang = x; S.ring.line = -1; S.ring.sent = false; draw() },
  'ring-ok'(x) { S.ring.ok = x; draw() },
  ring() {
    if (S.ring.ok !== 'yes') return pop(`Ask ${h(short(S.ring.who))} first. Koodu never calls without a yes.`, 'shield')
    S.ringing = true; S.ring.line = -1; S.ring.sent = false; draw()
    const step = () => {
      if (!S.ringing || S.at !== 'call') return
      S.ring.line += 1; draw()
      $('.talk')?.lastElementChild?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
      if (S.ring.line < CALLS[S.ring.lang].length - 1) later(film ? 2400 : 1500, step)
      else later(900, finishCall)
    }
    later(1300, step)
  },
  hangup() { S.ringing = false; S.ring.line = -1; draw(); pop('The call ended early. Nothing was sent.', 'end') },

  /* wraps and preferences */
  slide(by) { S.slide = Math.max(0, Math.min(slides().length - 1, S.slide + +by)); stopPlaying(); draw() },
  'wrap-of'(g) { S.g = g; S.slide = 0; stopPlaying(); draw() },
  wrap: (g) => go('wrap', { g: g || S.g, slide: 0 }),
  toggle(x) { if (x === 'showLikes') S.showLikes = !S.showLikes; else S.notify[x] = !S.notify[x]; draw() },
}
function finishCall() {
  if (!S.ringing || S.ring.sent) return
  S.ringing = false; S.ring.sent = true
  const lines = CALLS[S.ring.lang]
  const said = lines[3]
  const it = add({ g: 'family', kind: 'memory', call: true, by: S.ring.who, voice: 14, lang: S.ring.lang, title: 'A favourite childhood game', text: said[1], en: said[2] })
  S.ring.item = it.id
  contribute('family', 4); S.rain = ''
  draw()
  pop(`<b>${h(full(S.ring.who))} sent word</b><small>Namma Veedu · from a simulated call</small>`, S.ring.who)
}
function startTalk(x, alone) {
  const both = common(S.me, x.who ?? S.who)
  const g = both.includes(S.g) ? S.g : both[0]
  const other = x.who ?? S.who
  S.talk = { by: S.me, who: other, ask: x.ask, like: x.like, follow: x.follow, g, state: 'shared', alone }
  if (!alone) S.talk.item = add({ g, kind: 'talk', by: S.me, to: other, like: x.like, text: x.ask }).id
  S.answer = ''; S.answerBy = other === 'thatha' ? 'voice' : 'text'
  if (S.guided) S.step = STEPS.findIndex(([id]) => id === 'respond')
  go('respond')
  pop(alone ? `Sent to ${h(full(other))}, just between you two.` : `Shared with ${h(S.yards[g].name)}.`, 'chat')
}
function topicNow() {
  const both = shared(S.me, S.who)
  const theirs = likesOf(S.who).filter((x) => !both.includes(x))
  const all = [...both, ...theirs].flatMap((like) => (TOPICS[like] ?? [['', `How did you first get into ${like.toLowerCase()}?`, 'What would you tell a beginner?']]).map((x) => ({ like, x, both: both.includes(like) })))
  const { like, x, both: mutual } = all[S.topic % all.length] ?? { like: 'Family stories', x: TOPICS['Family stories'][0], both: false }
  return { like, mutual, event: x[0], ask: x[1], follow: x[2] }
}
const recLang = () => (S.rec.for ? 'en' : PEOPLE[S.me][2] === 'ta' ? 'ta' : 'en')
function script() {
  const lang = S.rec.lang || recLang()
  if (S.rec.for === 'family' && lang === 'en') return TRANSCRIPTS.quest
  return TRANSCRIPTS[`${S.me}_${lang}`] ?? TRANSCRIPTS[lang]
}
function fillWords() { const words = script(); S.rec.title = words[0]; S.rec.text = words[1] }

/* --- listening --- */
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-do]')
  if (!el) return
  const [name, ...args] = el.dataset.do.split('|')
  if (name === 'play' && args.length) return play(args[0])
  DO[name](...args)
})
document.addEventListener('submit', (e) => { e.preventDefault(); const [name, ...args] = e.target.dataset.go.split('|'); DO[name](...args) })
/** `data-in` keeps what is typed: "draft.name" is S.draft.name. The screen is redrawn only where it depends on it. */
document.addEventListener('input', (e) => {
  const path = e.target.dataset?.in
  if (!path) return
  const keys = path.split('.')
  let at = S
  while (keys.length > 1) at = at[keys.shift()]
  at[keys[0]] = e.target.value
  save()
  if (e.target.dataset.live !== undefined) draw()
})
$('#dlg').addEventListener('cancel', (e) => { e.preventDefault(); hide(); draw() })
$('#dlg').addEventListener('click', (e) => { if (e.target === e.currentTarget) { hide(); draw() } })
addEventListener('keydown', (e) => {
  if (dlg?.name === 'viewer' && !/INPUT|TEXTAREA/.test(e.target.tagName)) { if (e.key === 'ArrowRight') DO.turn(1); if (e.key === 'ArrowLeft') DO.turn(-1) }
  if (S.at === 'wrap' && !dlg && !/INPUT|TEXTAREA/.test(e.target.tagName)) { if (e.key === 'ArrowRight') DO.slide(1); if (e.key === 'ArrowLeft') DO.slide(-1) }
})
addEventListener('popstate', () => { const at = location.hash.slice(1) || 'landing'; if (SCREENS[at] && at !== S.at) { S.trail.pop(); hide(); go(at, {}, { keep: true }) } })
addEventListener('load', () => {
  document.documentElement.style.setProperty('--night', `url("${pic('night')}")`)
  // A saved visit opens on the first page, which offers to go on from where it stopped.
  S.at = SCREENS[location.hash.slice(1)] ? location.hash.slice(1) : 'landing'
  if (S.at === 'item' && !S.items.some((x) => x.id === S.open)) S.at = 'landing'
  fixPlace()
  shape()
  draw(true)
})
