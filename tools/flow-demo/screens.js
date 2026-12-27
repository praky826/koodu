/* What each screen shows. */
const btn = (word, act, cls = '', icon = '', id = '') => `<button class="bt ${cls}" ${id ? `id="${id}"` : ''} data-do="${act}">${icon ? i(icon) : ''}${word}</button>`
const link = (word, act, icon = '', id = '') => `<button class="txt" ${id ? `id="${id}"` : ''} data-do="${act}">${icon ? i(icon) : ''}${word}</button>`
const face = (id, cls = 'face') => `<img class="${cls}" src="${pic(`face-${id}`)}" alt="">`
const faces = (ids, most = 6) => `<span class="rw"><span class="faces">${ids.slice(0, most).map((id) => face(id)).join('')}</span>${ids.length > most ? `<span class="sm mu">and ${ids.length - most} more</span>` : ''}</span>`
const note = (words, icon = 'info') => `<p class="demo-note">${i(icon)}<span>${words}</span></p>`
const chips = (all, on, act, cls = '', label = (x) => t(x)) => `<div class="wrap ${cls ? 'big' : ''}">${all.map((x) => `<button class="chip ${cls}" id="c-${h(act)}-${h(x).replace(/\W+/g, '-')}" data-do="${act}|${h(x)}" aria-pressed="${on.includes(x)}">${on.includes(x) ? i('chk') : ''}${h(label(x))}</button>`).join('')}</div>`
const backTo = (word = '') => `<button class="back" data-do="back">${i('back')}${word || t('Back')}</button>`
const line = (icon, title, sub, act, id = '') => `<button class="line" ${id ? `id="${id}"` : ''} data-do="${act}">${PEOPLE[icon] ? face(icon) : `<span class="tile">${i(icon)}</span>`}<span class="g"><b>${title}</b>${sub ? `<span class="sm mu" style="display:block">${sub}</span>` : ''}</span>${i('go')}</button>`
const toggle = (word, sub, on, act, id) => `<button class="switch" role="switch" id="${id}" aria-checked="${on}" data-do="${act}"><span><b>${word}</b>${sub ? `<span class="sm mu" style="display:block">${sub}</span>` : ''}</span><i></i></button>`
const meter = (y) => { const n = stageOf(y); const part = Math.round(((y.points - REACH[n]) / (REACH[n + 1] - REACH[n])) * 100); return `<div class="meter" role="img" aria-label="Stage ${n + 1} of 5, ${STAGES[n]}">${STAGES.map((_, k) => `<i style="--f:${k < n ? 100 : k === n ? Math.max(8, part) : 0}%"></i>`).join('')}</div>` }
const stageWord = (y) => `${SPECIES[y.species].name} · ${t(STAGES[stageOf(y)])}`
const sum = (n, one, many) => `${n} ${n === 1 ? one : many}`

/* --- things people did --- */
function repliesOf(it) {
  if (!it.replies.length && !it.typing && S.shown.reply !== it.id) return ''
  return `<ul class="replies">${it.replies.map(([p, words, voice], n) => `<li>${face(p)}<div class="g"><b>${h(who(p))}</b>${voice ? player(`${it.id}r${n}`, words, 'en', voice, `the voice reply from ${short(p)}`) : ''}<div>${h(words)}</div></div></li>`).join('')}
    ${it.typing ? `<li class="typing">${face(it.typing)}<span>${h(short(it.typing))} is writing…</span></li>` : ''}</ul>
    ${S.shown.reply === it.id ? `<form class="say" data-go="reply|${it.id}"><label class="vh" for="say-${it.id}">Your reply</label><input class="in" id="say-${it.id}" placeholder="Say something back" maxlength="200" autocomplete="off"><button class="rnd" aria-label="Send reply">${i('send')}</button></form>` : ''}`
}
const actsOf = (it) => `<div class="acts"><button id="love-${it.id}" data-do="react|${it.id}|love" aria-pressed="${it.love.includes(S.me)}" aria-label="Love, ${it.love.length}">${i('heart')}${it.love.length || ''}</button><button id="laugh-${it.id}" data-do="react|${it.id}|laugh" aria-pressed="${it.laugh.includes(S.me)}" aria-label="Laugh, ${it.laugh.length}">${i('laugh')}${it.laugh.length || ''}</button><button id="rep-${it.id}" data-do="replying|${it.id}" aria-expanded="${S.shown.reply === it.id}">${i('chat')}${t('Reply')}</button></div>`
function saidLine(it) {
  const by = it.by ? h(who(it.by)) : ''
  if (it.kind === 'moment') return `${by} shared a moment`
  if (it.kind === 'memory') return it.call ? `${by} sent word from a call` : it.old ? `${by} added an old photo` : it.voice ? `${by} recorded a memory` : `${by} wrote down a memory`
  if (it.kind === 'quest') return `${by} completed a quest`
  if (it.kind === 'game') return `${['', 'One of you', 'Two of you', 'Three of you', 'Four of you'][it.names.length]} played Throwback Detective`
  if (it.kind === 'talk') return `${by} asked ${h(it.to === S.me ? 'you' : short(it.to))} something`
  if (it.kind === 'joined') return `${by} joined the courtyard`
  if (it.kind === 'began') return `${by} began this courtyard`
  return `The ${SPECIES[S.yards[it.g].species].name} reached a new stage`
}
const langLabel = (it) => (it.lang && it.lang !== 'en' ? ` · ${LANGS[it.lang][1]}` : '')
const onlyLabel = (it) => (it.only ? ` · ${it.only.length === 1 && it.only[0] === S.me && it.by === S.me ? 'only you' : 'only some of you'}` : '')
/** One entry of the journal. Opening it shows the whole thing. */
function entry(it, { where = false } = {}) {
  const place = where ? `${h(S.yards[it.g].name)} · ${when(it.at)}` : clock(it.at)
  const open = `<button class="g" data-do="item|${it.id}" id="open-${it.id}"><b style="display:block">${saidLine(it)}</b><span class="xs mu">${place}${langLabel(it)}${onlyLabel(it)}</span></button>`
  const light = { quest: 'chk', game: 'dice', stage: 'leaf', joined: 'users', began: 'pot' }[it.kind]
  if (light) {
    return `<article class="ent light"><div class="rw" style="align-items:flex-start"><span class="tile">${i(light)}</span>${open}</div>${['stage', 'joined', 'began'].includes(it.kind) ? (it.kind === 'stage' ? `<p class="sm" style="margin:4px 0 0 50px">${SPECIES[S.yards[it.g].species].grows[it.stage]}</p>` : '') : `<div style="margin-left:50px"><p class="sm" style="margin-top:4px">${h(it.text)}${it.note ? ` <span class="ink">${h(it.note)}</span>` : ''}</p>${actsOf(it)}${repliesOf(it)}</div>`}</article>`
  }
  const body = it.kind === 'moment'
    ? `<button class="shot" data-do="photo|${it.id}" aria-label="Open the photo${it.text ? `: ${h(it.text)}` : ''}"><img src="${pic(`photo-${it.photo}`)}" alt="" loading="lazy"></button>${it.text ? `<p class="ink">${h(it.text)}</p>` : ''}${it.voice ? player(`${it.id}v`, it.text || 'A voice caption', 'en', it.voice, 'the voice caption') : ''}`
    : it.kind === 'talk'
      ? `<h3 class="story">${h(it.text)}</h3>`
      : `${it.photo ? `<button class="shot" data-do="item|${it.id}" aria-label="Open the old photo"><img src="${pic(`photo-${it.photo}`)}" alt="" loading="lazy" style="filter:sepia(.5)"></button>` : ''}<h3 class="story" lang="${it.lang}">${h(it.title)}</h3>${it.voice ? player(it.id, it.text, it.lang, it.voice, it.title) : ''}<p class="sm" lang="${it.lang}">${h(it.text.length > 130 ? `${it.text.slice(0, 126).replace(/\s\S*$/, '')}…` : it.text)}</p>`
  return `<article class="ent"><div class="rw">${face(it.by)}${open}</div>${body}${actsOf(it)}${repliesOf(it)}</article>`
}
function feed(all) {
  let was = ''
  return all.map((it) => { const d = day(it.at); const head = d === was ? '' : `<div class="day">${d}</div>`; was = d; return head + entry(it) }).join('')
}
const yardCard = (g) => {
  const y = S.yards[g]
  const n = items(g).filter(isNew).length
  const word = n ? `<span class="dot"></span>${sum(n, 'new moment', 'new moments')}` : y.vit !== 'active' ? FRESH[y.vit] : S.done[g] ? 'Today’s quest is done' : g === 'mine' && y.members.length < 2 ? 'Ask your people in' : 'A quest for today'
  return `<button class="yard" id="yard-${g}" data-do="yard|${g}">${mini(shot(y))}<span class="words"><span class="xs mu">${h(y.type)} · ${sum(y.members.length, 'person', 'people')}</span><b>${h(y.name)}</b><span class="sm mu">${stageWord(y)}</span><span class="sm go-c" style="margin-top:4px">${word}</span></span></button>`
}
const yardPick = (act = 'journal') => `<div class="wrap" style="margin-top:18px" role="group" aria-label="Which courtyard">${myYards().map((g) => `<button class="chip" id="p-${act}-${g}" data-do="${act}|${g}" aria-pressed="${S.g === g}">${h(S.yards[g].name)}</button>`).join('')}</div>`

/* --- the inbox on Home --- */
function news() {
  const out = []
  const t2 = S.talk
  if (t2 && t2.who === S.me && ['shared', 'reading'].includes(t2.state)) out.push(line(t2.by, `${h(full(t2.by))} asked you something`, h(t2.ask), 'go|respond', 'news-ask'))
  if (t2?.reply && t2.by === S.me) out.push(line(t2.who, `${h(full(t2.who))} answered you`, h(t2.reply.text), 'go|respond', 'news-answer'))
  for (const g of snapFor()) out.push(line(SNAPS[g][0], `${h(full(SNAPS[g][0]))} sent a snap`, `${h(S.yards[g].name)} · opens once`, `snap|${g}`, `news-snap-${g}`))
  for (const p of piles()) out.push(line('cam', sum(p.all.length, 'new moment', 'new moments'), h(S.yards[p.g].name), `pile|${p.g}`, `news-${p.g}`))
  const story = S.items.find((x) => x.kind === 'memory' && x.by !== S.me && may(x) && dayOf(x.at) === dayOf(now()))
  if (story) out.push(line('mic', `${h(full(story.by))} left a memory`, h(story.title), `item|${story.id}`, 'news-memory'))
  out.push(line('gift', 'Last week’s wrap is ready', h(S.yards[S.g].name), `wrap|${S.g}`, 'news-wrap'))
  return out
}
const HELLO = { meera: 'Vanakkam', thatha: 'Vanakkam', paati: 'Vanakkam', rohit: 'Hi' }

/* --- weekly wrap --- */
function slides() {
  const y = S.yards[S.g]
  const all = items(S.g)
  const best = [...all.filter((x) => x.kind === 'moment')].sort((a, b) => b.love.length + b.laugh.length - a.love.length - a.laugh.length)[0]
  const story = all.find((x) => x.kind === 'memory' && x.voice) ?? all.find((x) => x.kind === 'memory')
  const quest = all.find((x) => x.kind === 'quest')
  const game = all.find((x) => x.kind === 'game')
  const talk = all.filter((x) => ['moment', 'memory', 'quest', 'game', 'talk'].includes(x.kind)).length
  const out = [{ cls: '', plant: true, small: '21 to 27 December', big: `A week in ${h(y.name)}`, words: h(y.about), say: `This was a week in ${y.name}. ${y.about}` }]
  if (best) out.push({ photo: best.photo, small: 'Best moment', big: h(best.text || 'No words needed'), words: `${h(full(best.by))}, ${day(best.at).toLowerCase() === 'today' ? 'today' : `on ${new Date(best.at).toLocaleDateString('en-IN', { weekday: 'long' })}`}. It got ${best.love.length + best.laugh.length} hearts and laughs.`, say: `The moment everyone stopped at: ${best.text}, from ${full(best.by)}.` })
  if (story) out.push({ cls: 'memo', small: 'Favourite memory', big: h(story.title), lang: story.lang, words: h(story.en ?? story.text), say: `${full(story.by)} told a story. ${story.en ?? story.text}` })
  if (quest) out.push({ cls: 'clay', small: 'Quest highlight', big: h(quest.text), words: quest.note ? `${h(full(quest.by))} did it. ${h(quest.note)}` : `${h(full(quest.by))} did it, and told the courtyard.`, say: `The quest of the week: ${quest.text} ${quest.note ?? ''}` })
  if (game) out.push({ cls: 'gold', small: 'Throwback Detective', big: 'Case closed', words: h(game.text), say: game.text })
  out.push({ cls: '', small: 'Together', num: talk, words: `things shared by the ${y.members.length} of you. Nobody is ranked, and nobody is counted out.`, say: `You shared ${talk} things together this week.` })
  out.push({ cls: '', plant: true, small: `Your ${SPECIES[y.species].name}`, big: STAGES[stageOf(y)], words: `${SPECIES[y.species].grows[stageOf(y)]}. Whatever has grown stays grown.`, say: `And your ${SPECIES[y.species].name} is ${STAGES[stageOf(y)].toLowerCase()}. See you next week.` })
  return out
}

const SCREENS = {
  landing: () => `<div class="land"><section class="scene hero">${plant('land', 'tulsi-4')}
      <div class="hero-words"><div class="brand" style="margin-bottom:22px">${MARK}Koodu</div><h1>Experience Koodu.</h1><p class="ink">Walk through a family and friends experience, from choosing your interests to growing a shared courtyard.</p>
      <div class="bts">${btn('Start the full experience', 'play', '', '', 'start-full')}${btn('Explore individual screens', 'explore', 'q', '', 'explore-all')}${S.best > 0 || S.tick ? btn(`Go on from ${STEPS[S.step][1].toLowerCase()}`, 'resume', 'q', '', 'resume') : ''}</div>
      ${note('Everyone here is made up. The people, stories, photos and events are sample data, and nothing you do leaves this page.')}</div></section>
    <div class="screen"><h2>Every courtyard has its own plant</h2><p style="margin:6px 0 18px">It grows when people do small things together.</p>
      <div class="yard-strip" tabindex="0" role="group" aria-label="Four sample courtyards">${Object.keys(YARDS).map((g) => `<div>${mini(shot(YARDS[g], 'active'))}<b>${YARDS[g].name}</b><span class="sm mu">${YARDS[g].type} · ${SPECIES[YARDS[g].species].name}</span></div>`).join('')}</div>
      <div class="sec" style="margin-top:44px"><h2>What you will do</h2></div>
      <ol class="seen">${[['you', 'Join as Meera', 'Pick what she enjoys, make a courtyard or accept an invitation, and choose a plant.'], ['chat', 'See both sides of a conversation', 'Meera asks Thatha about cricket. You answer as Thatha, then go back and read it as Meera.'], ['mic', 'Leave something behind', 'Share a photo, record a story, solve an old photograph, and finish the day’s quest.'], ['leaf', 'Watch it grow', 'See the plant respond, grow quiet, and come back. Then open the week’s wrap.']].map(([a, b, c]) => `<li><span class="tile">${i(a)}</span><div><b>${b}</b><p class="sm">${c}</p></div></li>`).join('')}</ol>
      <div class="wrap" style="margin-top:36px">${btn('Play the full Koodu experience', 'play', '', '', 'play-full')}${btn('Explore Koodu', 'explore', 'q', '', 'explore-koodu')}</div>
      <p class="sm" style="margin-top:18px">The whole walkthrough has 21 screens. You can skip, go back, or jump to any of them.</p></div></div>`,

  explore: () => `<div class="screen">${backTo('Demo’s first page').replace('data-do="back"', 'data-do="landing"')}<h1>Explore Koodu</h1><p style="margin:8px 0 22px">Go straight to any part. You are looking as Meera, and can change that at any time.</p>
    <div class="featg">${[['pot', 'Home', 'What is new, and your courtyards', 'home'], ['users', 'Courtyards', 'Four groups, four plants', 'courtyards'], ['cam', 'Moments', 'Photos, and snaps that open once', 'moments'], ['book', 'Memories', 'Stories worth keeping', 'memories'], ['path', 'Journal', 'Everything around the courtyard', 'journal'], ['leaf', 'Plant details', 'Six plants, five stages each', 'details'], ['drop', 'Plant vitality', 'What quiet days do to the leaves', 'vitality'], ['chat', 'Koodu Connect', 'Something to talk about', 'connect'], ['heart', 'Shared interests', 'What you have in common', 'match'], ['chk', 'Daily quest', 'One small thing to do together', 'quest'], ['dice', 'Games', 'Throwback Detective and more', 'games'], ['gift', 'Wraps', 'The week, looked back on', 'wrap'], ['call', 'Grandparent calling', 'A phone call, simulated', 'call'], ['you', 'Profile', 'Interests, language, privacy', 'profile'], ['pen', 'Create or join', 'Begin a courtyard', 'start'], ['tree', 'Choose a plant', 'Six to pick from', 'plant']].map(([a, b, c, d]) => line(a, b, c, `go|${d}`, `x-${d}`)).join('')}</div></div>`,

  welcome: () => `<div class="land full"><section class="scene hero">${plant('land', 'tulsi-4')}<div class="hero-words"><div class="brand" style="margin-bottom:22px">${MARK}Koodu</div><h1>${t('Your people. Your courtyard. Your memories.')}</h1><p>A little place for the people who matter. Share moments, collect stories and grow something together.</p>
    <div class="bts">${btn(t('Get started'), 'started', '', '', 'w-start')}${btn(t('I have an invite'), 'invited', 'q', '', 'w-invite')}</div><div class="wrap" style="margin-top:10px;gap:6px 24px">${link(t('Try the demo'), 'demo', '', 'w-demo')}${link(t('Already have an account'), 'signin', '', 'w-signin')}</div></div></section></div>`,

  signin: () => `<div class="screen narrow">${backTo()}<h1>Welcome back</h1><p style="margin:8px 0 18px">Who is signing in? In the app this asks for a name and a PIN. Here, choose one of the sample people.</p>${Object.keys(PERSONAS).map((p) => line(p, h(full(p)), myYards(p).map((g) => h(S.yards[g].name)).join(', '), `sign-as|${p}`, `sign-${p}`)).join('')}</div>`,

  language: () => `<div class="screen narrow"><h1>${t('Choose your language')}</h1><p style="margin:8px 0 20px">You can change it whenever you like.</p>
    <div role="radiogroup" aria-label="Language" class="cols" style="gap:10px">${Object.entries(LANGS).map(([k, [en, own]]) => `<button class="chip" role="radio" id="lang-${k}" style="min-height:64px;justify-content:space-between;padding:0 20px;font-size:1.125rem" aria-checked="${S.lang === k}" data-do="lang|${k}"><span lang="${k}">${own}</span><span class="sm">${k === 'en' ? '' : en}</span></button>`).join('')}</div>
    ${note('In this walkthrough, the main buttons and headings change language. Longer text stays in English, and stories stay in the language they were told in.')}
    ${S.guided ? '' : `<div style="margin-top:24px">${btn(t('Continue'), 'onward|interests', 'wide')}</div>`}</div>`,

  interests: () => `<div class="screen narrow"><h1>${t('What do you enjoy?')}</h1><p style="margin:8px 0 22px">Tell us a little about yourself. We’ll help you find things you and your people have in common.</p>
    <div class="rw" style="margin-bottom:18px">${face('meera')}<span class="sm mu">These are Meera’s. Change them as you like.</span></div>
    ${chips([...LIKES, ...S.likes.meera.filter((x) => !LIKES.includes(x))], S.likes.meera, S.me === 'meera' ? 'like' : 'like', 'like')}
    <form class="say" data-go="like-own" style="margin-top:20px"><label class="vh" for="own">Something else you enjoy</label><input class="in" id="own" data-in="custom" value="${h(S.custom)}" placeholder="Something else, like carrom" maxlength="24" autocomplete="off"><button class="bt q" style="min-height:46px">Add</button></form>
    <p class="sm" style="margin-top:22px">${S.likes.meera.length ? `${sum(S.likes.meera.length, 'thing', 'things')} chosen. ` : 'Nothing chosen yet. '}Koodu only uses these to suggest something to talk about, with people who chose the same.</p>
    ${S.guided ? '' : `<div style="margin-top:22px">${btn(t('Continue'), 'onward|start', 'wide', '', 'likes-next')}</div>`}</div>`,

  start() {
    if (S.way === 'join') {
      const y = S.yards.family
      return `<div class="screen narrow"><button class="back" data-do="way|">${i('back')}${t('Back')}</button>${S.joined ? `<div class="arrive">${mini(shot(y), 'height:240px;margin-bottom:20px')}<h1>Rohit is one of them now.</h1><p style="margin:8px 0 16px">Namma Veedu has ${y.members.length} people. He sees what is shared from today, and can leave whenever he likes.</p>${faces(['rohit', ...y.members.filter((p) => p !== 'rohit')], 7)}<div class="wrap" style="margin-top:24px">${S.guided ? '' : btn(t('Choose your plant'), 'go|plant', '', 'leaf')}${btn('See Namma Veedu', 'yard|family', 'q')}</div></div>` : `
        <h1>Meera invited you to Namma Veedu.</h1><p style="margin:8px 0 18px">Here you are Rohit, opening a link from Meera.</p>
        <div class="card" style="padding:0;overflow:hidden">${mini(shot(y), 'height:230px;border-radius:0')}<div style="padding:18px"><div class="rw">${face('meera')}<div class="g"><b>${h(y.name)}</b><span class="sm mu" style="display:block">${y.type} · ${y.members.length} people · begun by Meera</span></div></div><p class="sm" style="margin:14px 0">${y.about} They share one plant, a ${SPECIES[y.species].name}.</p>${faces(y.members, 6)}</div></div>
        <div class="wrap" style="margin-top:20px">${btn('Join', 'join', 'g', '', 'join')}${btn('Not now', 'decline', 'q')}</div>`}</div>`
    }
    if (S.way === 'create') {
      const y = S.yards.mine
      return `<div class="screen narrow"><button class="back" data-do="way|">${i('back')}${t('Back')}</button><h1>${S.made ? h(y.name) : t('Create a courtyard')}</h1>
        ${S.made ? `<p style="margin:8px 0 18px">${h(y.type)} · ${sum(y.members.length, 'person', 'people')}. Next, it needs a plant.</p>${faces(y.members)}<div class="wrap" style="margin:20px 0 0">${btn('Ask people in', 'invite', 'q', 'plus', 'ask-in')}${S.guided ? '' : btn(t('Choose your plant'), 'go|plant', '', 'leaf')}</div><div class="sec"><h2>Change it</h2></div>` : '<p style="margin:8px 0 0">For any group of people you would like to stay close to.</p>'}
        <form data-go="create"><label class="field"><span>What do you call yourselves?</span><input class="in" id="yard-name" data-in="draft.name" value="${h(S.draft.name)}" maxlength="40" placeholder="Terrace Gang" autocomplete="off"></label>
        <div class="wrap" style="margin-top:10px">${['Terrace Gang', 'Filter Coffee Club', 'Sunday Carrom'].map((x) => `<button type="button" class="chip" data-do="draft-name|${x}">${x}</button>`).join('')}</div>
        <div class="field"><span class="label" id="ty">What kind of group is it?</span>${chips(TYPES, [S.draft.type], 'type')}</div>
        <div class="field"><span class="label">What do you all enjoy? You can leave this out.</span>${chips(['Cricket', 'Music', 'Movies', 'Cooking', 'Travel', 'Festivals'], S.draft.likes, 'draft-like')}</div>
        <button class="bt wide" id="create" style="margin-top:26px">${S.made ? 'Save changes' : t('Create a courtyard')}</button></form></div>`
    }
    return `<div class="screen narrow"><h1>${t('Your courtyard')}</h1><p style="margin:8px 0 20px">A courtyard is a small, private place for one group of people.</p>
      ${line('plus', t('Create a courtyard'), S.made ? `You made ${h(S.yards.mine.name)}` : 'For family, cousins, a hostel room, a club', 'way|create', 'way-create')}${line('link', t('Join a courtyard'), S.joined ? 'Rohit joined Namma Veedu' : 'Open an invitation from Meera', 'way|join', 'way-join')}</div>`
  },

  plant() {
    const y = S.yards[S.target]
    const old = S.target !== 'mine'
    const on = S.pickedPlant === 'keep' ? y.species : S.pickedPlant || (old ? y.species : S.pickedPlant)
    const now = SPECIES[y.species]
    return `<div class="screen"><h1>${t('Choose your plant')}</h1><p style="margin:8px 0 20px">For ${h(y.name)}. ${old ? 'Everyone there shares it. A new plant keeps every stage you have reached.' : 'Everyone there will share it.'}</p>
      ${S.made && S.joined ? `<div class="wrap" style="margin-bottom:18px">${['mine', 'family'].map((g) => `<button class="chip" data-do="target|${g}" aria-pressed="${S.target === g}">${h(S.yards[g].name)}</button>`).join('')}</div>` : ''}
      <div class="cols split"><div><div class="mini scene" style="height:clamp(260px,44cqh,420px);border-radius:26px">${plant('pick', `${y.species}-4`)}</div>
        <div style="margin-top:16px"><h2 style="font:400 1.75rem/1.2 var(--serif)">${now.name}</h2><p class="sm"><i>${now.latin}</i></p><p class="ink" style="margin:10px 0">${now.why}</p><p class="sm">Good for ${now.fit[0].toLowerCase() + now.fit.slice(1)}. When it flourishes: ${now.mile.toLowerCase()}.</p></div>
        <div class="stages" style="margin-top:14px" role="img" aria-label="Five stages: ${now.grows.join(', ')}">${STAGES.map((s, n) => `<div>${mini(`${y.species}-${n}`)}${t(s)}</div>`).join('')}</div></div>
      <div><div class="picks" role="group" aria-label="Six plants">${Object.entries(SPECIES).map(([k, p]) => `<button class="pick" id="pick-${k}" data-do="species|${k}" aria-pressed="${on === k}">${mini(`${k}-4`)}<b>${p.name}</b><span class="xs mu">${p.mile}</span></button>`).join('')}</div>
        <div class="wrap" style="margin-top:18px">${btn('Surprise me', 'surprise', 'q', 'flip', 'surprise')}${old ? btn(`Keep the ${SPECIES[YARDS[S.target].species].name}`, 'species|keep', 'q', 'chk', 'keep') : ''}${S.guided ? '' : btn('Go to the courtyard', `yard|${S.target}`)}</div></div></div></div>`
  },

  home() {
    const all = news()
    const sleepy = myYards().find((g) => S.yards[g].vit !== 'active') ?? myYards().find((g) => !S.done[g])
    const q = QUESTS[sleepy]
    return `<div class="screen"><h1>${HELLO[S.me] ?? 'Vanakkam'}, ${h(short(S.me))}.</h1><p style="margin:8px 0 20px">Sunday evening. Here’s what’s happening with your people.</p>
      <div style="border-block:1px solid var(--line);max-width:640px">${all.length === 1 ? all[0] : `<button class="line" id="away" data-do="away" aria-expanded="${!!S.shown.away}"><span class="tile">${i('bell')}</span><span class="g">${all.length} things happened while you were away.</span><svg class="i" viewBox="0 0 24 24" aria-hidden="true" style="rotate:${S.shown.away ? '-90deg' : '90deg'}">${ICONS.go}</svg></button>${S.shown.away ? all.join('') : ''}`}</div>
      <div class="sec"><h2>${t('My courtyards')}</h2>${S.me === 'meera' ? link('Create or join', 'go|start', 'plus') : ''}</div><div class="yards">${myYards().map(yardCard).join('')}</div>
      ${sleepy ? `<div class="sec"><h2>Something small for today</h2></div><div style="max-width:640px">${line('leaf', q.title, h(S.yards[sleepy].name), `quest|${sleepy}`, 'suggest')}</div>` : ''}</div>`
  },
  courtyards: () => `<div class="screen"><h1>${t('My courtyards')}</h1><p style="margin:8px 0 22px">Each group is its own place, with its own people and its own plant. What is shared in one is never seen in another.</p><div class="yards">${myYards().map(yardCard).join('')}</div>
    <div class="wrap" style="margin-top:22px">${S.me === 'meera' ? btn('Create or join', 'go|start', 'q', 'plus') : ''}</div>${S.me === 'meera' ? '' : note(`${h(short(S.me))} only sees the courtyards they belong to.`, 'lock')}</div>`,

  match() {
    const mine = likesOf(S.me)
    const both = shared(S.me, S.who)
    const theirs = likesOf(S.who)
    const [a, b] = [h(short(S.me)), h(short(S.who))]
    const words = both.map((x) => h(t(x) === x ? likeWord(x) : t(x)))
    return `<div class="screen"><h1>What you have in common</h1><p style="margin:8px 0 20px">Choose someone. Koodu compares only what each of you picked yourselves.</p>
      <div class="cols split"><div><div class="who" role="group" aria-label="People">${near().slice(0, 12).map((p) => `<button id="who-${p}" data-do="person|${p}" aria-pressed="${S.who === p}">${face(p)}${h(short(p))}</button>`).join('')}</div></div>
      <div class="card" aria-live="polite"><div class="pair">${[[S.me, mine], [S.who, theirs]].map(([p, all]) => `<div>${face(p)}<b>${h(full(p))}</b><div class="wrap" style="gap:6px;margin-top:10px">${all.map((x) => `<span class="pill ${both.some((y) => y.toLowerCase() === x.toLowerCase()) ? 'both' : ''}">${h(t(x))}</span>`).join('') || '<span class="sm mu">Nothing shared yet</span>'}</div></div>`).join('')}</div>
        <div class="match" style="padding-bottom:8px">${both.length ? `<h2>${a} and ${b} both enjoy ${list(words)}.</h2><p class="sm">You each chose ${list(both.map((x) => h(x)))} in your interests. That is the only reason.</p>` : `<h2>Nothing the same yet, and that’s fine.</h2><p class="sm">${b} chose ${h(list(theirs.map(likeWord)) || 'nothing yet')}. That is a good thing to ask about.</p>`}</div>
        ${btn(both.length ? 'Find something to talk about' : `Ask ${b} about it`, `connect|${S.who}`, 'wide', 'chat', 'to-connect')}</div></div></div>`
  },
  connect() {
    const x = topicNow()
    const g = common(S.me, S.who)[0]
    const lang = PEOPLE[S.who][2]
    const kept = S.saved.filter((s) => s.me === S.me)
    return `<div class="screen narrow"><h1>Something to talk about</h1><div class="wrap" style="margin:16px 0 18px" role="group" aria-label="With whom">${near().slice(0, 7).map((p) => `<button class="chip" id="with-${p}" data-do="person|${p}" aria-pressed="${S.who === p}" style="padding-left:6px">${face(p).replace('class="face"', 'class="face" style="width:32px;height:32px"')}${h(short(p))}</button>`).join('')}</div>
      <div class="starter" aria-live="polite"><div class="wrap" style="gap:8px"><span class="pill ${x.mutual ? 'both' : ''}">${x.mutual ? 'You both enjoy' : `${h(short(S.who))} enjoys`} ${h(likeWord(x.like))}</span><span class="tag">Sample event</span></div>
        ${x.event ? `<p style="margin-top:16px">${x.event}</p>` : ''}<h2>${h(x.ask)}</h2><p>And then: “${h(x.follow)}”</p>
        ${player('starter', x.ask, 'en', length(x.ask), 'the question')}
        <p class="sm">${h(short(S.who))} prefers ${LANGS[lang][0]}${lang === 'en' ? '' : `, so ${LANGS[lang][1]} is a nice way to begin`}.</p></div>
      <div class="cols" style="grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:10px;margin-top:16px">${btn('Start conversation', 'start', '', 'chat', 'talk-start')}${btn(`Share with ${h(S.yards[g].name)}`, 'share', 'q', 'users', 'talk-share')}</div>
      <div class="wrap" style="gap:6px 26px;margin-top:8px">${link('Save for later', 'keep', 'save', 'talk-save')}${link('Another topic', 'topic', 'flip', 'talk-other')}</div>
      <p class="sm">Start conversation goes to ${h(short(S.who))} alone. Sharing lets the whole courtyard join in.</p>
      ${kept.length ? `<div class="sec"><h2>Saved for later</h2></div>${S.saved.map((s, n) => (s.me === S.me ? `<div class="line">${face(s.who)}<span class="g sm">${h(s.ask)}</span><button class="txt" data-do="use-kept|${n}">Send</button><button class="rnd" data-do="unkeep|${n}" aria-label="Remove">${i('x')}</button></div>` : '')).join('')}` : ''}
      ${note('The event and the question are written for this demo. Nothing here is live news, and no AI is running.')}</div>`
  },
  respond() {
    const x = S.talk
    if (!x) return `<div class="screen narrow"><h1>Both sides of a talk</h1><p style="margin:8px 0 20px">Someone has to ask first. Meera has a question ready for Thatha.</p><div class="card"><div class="rw">${face('meera')}<p class="ink g">Ask Thatha Raghavan about the most memorable cricket match he has watched.</p></div></div><div class="wrap" style="margin-top:18px">${btn('Share it with Namma Veedu', 'demo-talk', '', 'users', 'demo-talk')}${btn('Choose another question', 'new-talk', 'q')}</div></div>`
    const place = x.alone ? 'just between you two' : h(S.yards[x.g].name)
    const asked = `<div class="starter">${x.alone ? '' : `<span class="pill">${h(S.yards[x.g].name)}</span>`}<h2>${h(x.ask)}</h2><p>And then: “${h(x.follow)}”</p></div>`
    const side = `<span class="side">${face(S.me)}${h(full(S.me))}’s view</span>`
    if (S.me === x.who && ['shared', 'reading'].includes(x.state)) {
      return `<div class="screen narrow">${side}<div class="arrive"><h1 style="margin-top:18px">${h(short(x.by))} asked you something</h1><p style="margin:6px 0 16px">${x.alone ? 'Only you two can see this.' : `In ${place}. The others can read your answer too.`}</p>${asked}</div>
        <div class="tabs" role="group" aria-label="How to answer"><button data-do="answer-by|voice" id="by-voice" aria-pressed="${S.answerBy === 'voice'}">Say it</button><button data-do="answer-by|text" id="by-text" aria-pressed="${S.answerBy === 'text'}">Write it</button></div>
        ${S.answerBy === 'voice' ? `<div class="recorder">${S.rec.stage === 'heard' ? `<div style="display:grid;place-items:center">${player('answer', S.answer, 'en', length(S.answer), 'your answer')}</div><p class="ink" style="margin:6px 0 16px">${h(S.answer)}</p><div class="wrap" style="justify-content:center">${btn('Send to ' + h(short(x.by)), 'answer-send', '', 'send', 'send-answer')}${btn('Record again', 'answer-by|voice', 'q')}</div>` : `<button class="rec ${S.rec.stage === 'on' ? 'on' : ''}" id="answer-rec" data-do="answer-rec" aria-label="${S.rec.stage === 'on' ? 'Stop recording' : 'Record your answer'}">${S.rec.stage === 'on' ? '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><rect x="7" y="7" width="10" height="10" rx="2" fill="currentColor"/></svg>' : i('mic')}</button><div class="clock">0:00</div>${S.rec.stage === 'on' ? liveBars : '<p class="sm">Press, talk, press again.</p>'}`}</div>${note('A pretend recording. Your microphone is not used, and a sample answer appears when you stop.', 'mic')}`
        : `<label class="vh" for="answer">Your answer</label><textarea class="in" id="answer" data-in="answer" placeholder="Take your time">${h(S.answer)}</textarea><div class="wrap" style="margin-top:14px">${btn('Send to ' + h(short(x.by)), 'answer-send', '', 'send', 'send-answer')}${btn('Use a sample answer', 'answer-sample', 'q', '', 'sample-answer')}</div>`}</div>`
    }
    if (S.me === x.who) return `<div class="screen narrow">${side}<h1 style="margin-top:18px">Sent.</h1><p style="margin:8px 0 18px">${h(short(x.by))} will see it ${x.alone ? 'here, and nobody else' : `in ${place}`}.</p>${said(x)}<div style="margin-top:20px">${btn(`Go back to ${h(short(x.by))}`, 'see-back', '', 'flip', 'see-back')}</div></div>`
    if (S.me !== x.by) return `<div class="screen narrow">${side}<h1 style="margin-top:18px">${x.alone || !S.yards[x.g].members.includes(S.me) ? 'Nothing for you here' : `Going on in ${place}`}</h1>${x.alone || !S.yards[x.g].members.includes(S.me) ? `<p style="margin:8px 0">${x.alone ? 'Two people are talking, just between themselves' : 'This talk is in a courtyard you are not part of'}. In the app you would never know.</p>` : `${asked}${x.reply ? said(x) : ''}`}<div style="margin-top:20px">${btn('Go back to ' + h(short(x.by)), `as|${x.by}`, 'q')}</div></div>`
    if (!x.reply) return `<div class="screen narrow">${side}<h1 style="margin-top:18px">Your question is on its way</h1><p style="margin:6px 0 16px">${x.alone ? `Sent to ${h(full(x.who))}, ${place}.` : `Shared in ${place}. ${h(full(x.who))} got a note about it.`}</p>${asked}<div class="card" style="margin-top:18px"><div class="rw">${face(x.who)}<div class="g"><b>What does ${h(short(x.who))} see?</b><p class="sm">Change places, and answer.</p></div></div><div style="margin-top:14px">${btn(`See it as ${h(short(x.who))}`, 'see-other', 'wide', 'flip', 'see-other')}</div></div></div>`
    return `<div class="screen narrow">${side}<div class="arrive"><h1 style="margin-top:18px">${h(short(x.who))} answered</h1><p style="margin:6px 0 16px">${h(x.ask)}</p>${said(x)}</div>
      ${(x.after ?? []).map((w) => `<div class="rw" style="margin-top:14px;align-items:flex-start">${face(S.me)}<p class="ink g">${h(w)}</p></div>`).join('')}
      <form class="say" data-go="talk-back" style="margin-top:18px"><label class="vh" for="talk-back">Say something back</label><input class="in" id="talk-back" placeholder="${h(x.follow)}" autocomplete="off" maxlength="200"><button class="rnd" aria-label="Send">${i('send')}</button></form>
      <div class="wrap" style="margin-top:22px">${x.item ? btn('See it in the courtyard', `item|${x.item}`, 'q', 'path', 'talk-item') : ''}${btn('Ask something else', 'new-talk', 'q', 'chat')}</div></div>`
  },

  yard() {
    const y = S.yards[S.g]
    const q = QUESTS[S.g]
    const done = S.done[S.g]
    return `<div class="yard-page"><section class="scene" data-rain="${S.g}"><div class="yard-head"><button class="rnd" style="background:#0c1712c9" data-do="go|home" aria-label="Home">${i('back')}</button><button class="pillb" id="switch-yard" data-do="yards" aria-haspopup="dialog">${h(y.name)}<svg class="i" viewBox="0 0 24 24" style="width:16px;rotate:90deg" aria-hidden="true">${ICONS.go}</svg></button></div>
      <button data-do="go|details" id="to-plant" aria-label="${SPECIES[y.species].name}, ${STAGES[stageOf(y)]}. Open plant details"></button>${plant(`yard-${S.g}`, shot(y))}</section>
      <div class="yard-body"><p class="sm">${h(y.type)} · ${sum(y.members.length, 'person', 'people')}</p><h1 style="font-size:1.75rem">${h(y.name)}</h1>${meter(y)}
        <p class="sm" data-vit="${y.vit}"><span class="ink">${stageWord(y)}.</span> ${y.vit === 'active' && !y.points ? 'It has just been planted.' : LATELY[y.vit]}</p>
        <div class="card quest" style="margin-top:20px"><span class="sm mu">${t('Today’s quest')} · About ${q.mins} min</span><h3>${q.title}</h3>${done ? `<p class="sm rw" style="gap:7px"><span class="go-c">${i('chk')}</span>You did this one.</p>${link('Look at it again', 'quest')}` : `<p class="sm" style="margin-bottom:16px">${q.body}</p>${btn(t('Let’s do it'), 'quest', 'wide', '', 'to-quest')}`}</div>
        <div class="do4">${[['cam', 'Share a moment', 'camera'], ['mic', 'Leave a memory', 'tell-story'], S.g === 'family' ? ['call', 'Call a grandparent', 'go|call'] : ['chat', 'Find a topic', 'connect'], ['dice', 'Play a game', 'go|games']].map(([a, b, c]) => `<button data-do="${c}"><span class="tile">${i(a)}</span>${t(b)}</button>`).join('')}</div>
        <div class="sec"><h2>${t('Around the courtyard')}</h2>${link('See all', `journal|${S.g}`, '', 'see-all')}</div>${feed(items(S.g).slice(0, 4))}
        <div class="sec"><h2>Who is here</h2>${S.g === 'mine' ? link('Ask people in', 'invite', 'plus') : ''}</div>${faces(y.members, 9)}</div></div>`
  },
  quest() {
    const q = QUESTS[S.g]
    const y = S.yards[S.g]
    const done = S.done[S.g]
    const old = q.photo ? `<div class="old" style="margin:18px 0"><img src="${pic(`photo-${q.photo}`)}" alt="A street hung with lights, in an old, faded print"></div>` : ''
    if (done) {
      const right = done === 'guess' ? `<p class="ink" style="margin:12px 0">${S.guess === q.right ? `Yes, ${q.right}.` : `It was ${q.right}, not ${S.guess}.`} The street had just got its first electric lights for the festival.</p>` : ''
      return `<div class="screen"><div class="cols split"><div class="mini scene" data-rain="${S.g}" style="height:clamp(280px,46cqh,460px);border-radius:26px">${plant(`yard-${S.g}`, shot(y))}</div><div><p class="sm">${h(y.name)}</p><h1>${{ memory: 'That one is worth keeping.', guess: 'Good looking.', moment: 'Nicely spotted.' }[done] ?? 'That was time well spent.'}</h1>${right}<p style="margin:10px 0 4px">Your ${SPECIES[y.species].name} is a little further along.</p>${meter(y)}
        ${S.told[S.g] ? `<p class="sm rw" style="margin:16px 0"><span class="go-c">${i('chk')}</span>The courtyard knows you did it.</p>` : `<p class="sm" style="margin:16px 0 0">Only you can see that you did this, unless you tell them.</p>${link('Tell the courtyard', 'tell', 'users', 'tell')}`}
        <div class="wrap" style="margin-top:14px">${btn('See the plant', `yard|${S.g}`, '', 'leaf', 'see-plant')}${btn(t('Around the courtyard'), `journal|${S.g}`, 'q')}</div></div></div>${questPick()}</div>`
    }
    return `<div class="screen narrow"><p class="sm">${h(y.name)} · About ${q.mins} min</p><h1 style="margin-top:6px">${q.title}</h1><p style="margin:10px 0 4px">${q.body}</p>${old}
      <ol style="margin-top:18px">${q.steps.map((s, n) => `<li class="clue"><span class="num">${n + 1}</span><span class="g">${s}</span></li>`).join('')}</ol>
      ${q.kind === 'guess' ? `<div class="wrap" style="margin:8px 0 18px" role="group" aria-label="The year">${q.years.map((x) => `<button class="chip like" id="year-${x}" data-do="quest-year|${x}" aria-pressed="${S.guess === x}">${x}</button>`).join('')}</div>${btn('That’s my guess', 'quest-done|guess', 'wide', '', 'quest-main')}`
        : `<div class="cols" style="gap:10px;margin-top:20px">${q.kind === 'moment' ? btn('Share a photo of it', 'quest-photo', 'wide', 'cam', 'quest-main') + btn('Tell it in your voice', 'quest-record', 'wide q', 'mic') : btn(t('Record a memory'), 'quest-record', 'wide', 'mic', 'quest-main')}${btn(q.kind === 'moment' ? 'I told them already' : t('I had the conversation'), 'quest-done|offline', 'wide q', '', 'quest-offline')}</div>`}
      <p class="sm" style="margin-top:14px">You can do it away from the phone. Opening this page counts for nothing, and nobody hears if you skip it.</p>${questPick()}</div>`
  },

  moments() {
    if (S.shoot) return shooting()
    const p = piles()
    const snaps = snapFor()
    const recent = myYards().flatMap((g) => items(g)).filter((x) => x.kind === 'moment').sort((a, b) => b.at - a.at)
    const seen = new Set()
    const once = recent.filter((x) => { const k = `${x.by}${x.photo}${x.text}`; return !seen.has(k) && seen.add(k) })
    const n = S.shown.more ? 20 : 5
    return `<div class="screen"><h1>${t('Moments')}</h1><p style="margin:8px 0 20px">A photo and a few words, for the people you choose.</p>${btn(t('Take a moment'), 'camera', 'clay', 'cam', 'take')}
      ${p.length ? `<div class="sec"><h2>${t('New to you')}</h2></div><div class="piles">${p.map(({ g, all }) => `<button class="pile" id="pile-${g}" data-do="pile|${g}"><span class="stack" style="display:block">${[...all].reverse().slice(-3).map((x) => `<img src="${pic(`photo-${x.photo}`)}" alt="">`).join('')}</span><b>${h(S.yards[g].name)}</b><em>${sum(all.length, 'new moment', 'new moments')}</em></button>`).join('')}</div>` : '<p class="sm" style="margin-top:22px">You have seen everything that is new.</p>'}
      ${snaps.length ? `<div class="sec"><h2>Snaps</h2></div><div style="max-width:640px">${snaps.map((g) => line(SNAPS[g][0], `From ${h(full(SNAPS[g][0]))}`, `${h(S.yards[g].name)} · opens once, then it is gone`, `snap|${g}`, `snap-${g}`)).join('')}</div>` : ''}
      <div class="sec"><h2>${t('Recent moments')}</h2></div><div class="feed">${once.slice(0, n).map((x) => entry(x, { where: true })).join('')}</div>${once.length > n ? link('Show earlier', 'more') : ''}</div>`
  },
  memories() {
    const all = myYards().flatMap((g) => items(g)).filter((x) => x.kind === 'memory').sort((a, b) => b.at - a.at)
    const q = S.find.trim().toLowerCase()
    const hit = (x) => !q || [x.title, x.title_en, x.text, x.en, full(x.by), S.yards[x.g].name].join(' ').toLowerCase().includes(q)
    let show = all.filter((x) => !x.old && hit(x))
    if (S.sub === 'voice') show = show.filter((x) => x.voice)
    if (S.sub === 'written') show = show.filter((x) => !x.voice)
    if (S.sub === 'replies') show = show.filter((x) => x.replies.length)
    const old = all.filter((x) => x.old && hit(x))
    const card = (x) => `<button class="line" id="mem-${x.id}" data-do="item|${x.id}" style="align-items:flex-start;padding:16px 0">${x.photo ? `<img src="${pic(`photo-${x.photo}`)}" alt="" style="width:92px;height:92px;object-fit:cover;border-radius:14px;filter:sepia(.5)">` : face(x.by)}<span class="g"><b lang="${x.lang}" style="font:400 1.25rem/1.3 var(--serif);display:block">${h(x.title)}</b><span class="xs mu">${h(who(x.by))} · ${h(S.yards[x.g].name)} · ${day(x.at)}${langLabel(x)}${onlyLabel(x)}</span><span class="sm mu" lang="${x.lang}" style="display:block;margin-top:5px">${h(x.text.slice(0, 96).replace(/\s\S*$/, ''))}…</span><span class="xs go-c" style="display:flex;gap:14px;margin-top:6px">${x.voice ? `${mmss(x.voice)} of voice` : 'Written'}${x.replies.length ? `<span>${sum(x.replies.length, 'reply', 'replies')}</span>` : ''}</span></span></button>`
    const none = `<p style="padding:18px 0">${q ? 'Nothing with those words. Try a name, or one word from the story.' : 'Nothing here yet.'}</p>`
    return `<div class="screen"><h1>${t('Memories')}</h1><p style="margin:8px 0 20px">The stories worth keeping, in the voice they were told in.</p>
      <div class="wrap">${btn(t('Tell a story'), 'tell-story', '', 'mic', 'tell-story')}${btn(t('Find a memory'), 'finding', 'q', 'find', 'finding')}</div>
      ${S.finding ? `<div style="max-width:520px;margin-top:16px"><label class="vh" for="find">A person, a courtyard or a word</label><input class="in" id="find" type="search" data-in="find" data-live value="${h(S.find)}" placeholder="A person, a courtyard or a word" autocomplete="off"></div>` : ''}
      <div class="tabs" role="group" aria-label="Kinds of memories">${[['stories', 'Stories'], ['wraps', 'Wraps'], ['old', 'Old photos']].map(([k, w]) => `<button id="tab-${k}" data-do="tab|${k}" aria-pressed="${S.tab === k}">${t(w)}</button>`).join('')}</div>
      ${S.tab === 'stories' ? `<div class="sub" role="group" aria-label="Which stories">${[['all', 'All'], ['voice', 'Voice'], ['written', 'Written'], ['replies', 'With replies']].map(([k, w]) => `<button id="sub-${k}" data-do="sub|${k}" aria-pressed="${S.sub === k}">${t(w)}</button>`).join('')}</div><div class="feed" id="stories">${show.map(card).join('') || none}</div>` : ''}
      ${S.tab === 'old' ? `<div class="feed" id="old">${old.map(card).join('') || none}</div><div style="margin-top:12px">${btn('Solve an old photo', 'go|games', 'q', 'dice')}</div>` : ''}
      ${S.tab === 'wraps' ? `<div class="feed"><h2>This week is still unfolding.</h2><p class="sm" style="margin:6px 0 20px">Your weekly wrap will be ready on Saturday evening.</p><h2>Last week</h2>${myYards().map((g) => line('gift', h(S.yards[g].name), '21 to 27 December · illustrative', `wrap|${g}`, `wrap-${g}`)).join('')}</div>` : ''}</div>`
  },
  record() {
    const r = S.rec
    const lang = r.lang || recLang()
    if (r.stage === 'shared') {
      const it = S.items.find((x) => x.id === r.id)
      return `<div class="screen narrow"><h1>${r.to === 'me' ? 'Kept, just for you.' : 'It’s with them now.'}</h1><p style="margin:8px 0 6px">${r.to === 'yard' ? `Everyone in ${h(S.yards[it.g].name)} can hear it and reply.` : r.to === 'me' ? 'Nobody else can see it, and nobody is told.' : `Only ${h(list(r.people.map(short)))} can hear it.`}</p>${entry(it)}<div class="wrap" style="margin-top:16px">${btn('See it in the journal', `journal|${it.g}`, '', 'path', 'rec-journal')}${btn('Tell another', 'tell-story', 'q', 'mic')}</div></div>`
    }
    return `<div class="screen narrow"><h1>${r.for ? 'What did they say?' : t('Record a memory')}</h1><p style="margin:8px 0 0">${r.for ? h(QUESTS[r.for].title) : { paati: 'Something from when you were small, Paati?', thatha: 'Something from the old days, Thatha?', rohit: 'Something from the hostel?' }[S.me] ?? 'Something small that made you laugh. Start anywhere.'}</p>
      <div class="tabs" role="group" aria-label="Speak or write"><button id="mode-voice" data-do="mode|voice" aria-pressed="${r.mode === 'voice'}">Say it</button><button id="mode-text" data-do="mode|text" aria-pressed="${r.mode === 'text'}">Write it</button></div>
      ${r.mode === 'voice' && ['idle', 'on', 'writing'].includes(r.stage) ? `<div class="wrap" role="radiogroup" aria-label="Which language" style="justify-content:center">${Object.entries(LANGS).map(([k, [, own]]) => `<button class="chip" role="radio" lang="${k}" id="rl-${k}" data-do="rec-lang|${k}" aria-checked="${lang === k}" ${r.stage === 'on' ? 'disabled' : ''}>${own}</button>`).join('')}</div>
        <div class="recorder">${r.stage === 'writing' ? '<div style="padding:40px 0"><p class="ink">Writing down your words…</p><p class="sm">Simulated for this demo.</p></div>' : `<button class="rec ${r.stage === 'on' ? 'on' : ''}" id="rec" data-do="rec" aria-label="${r.stage === 'on' ? 'Stop recording' : 'Start recording'}">${r.stage === 'on' ? '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><rect x="7" y="7" width="10" height="10" rx="2" fill="currentColor"/></svg>' : i('mic')}</button><div class="clock" role="timer">0:00</div>${r.stage === 'on' ? `${liveBars}<p class="sm" style="margin-top:8px">Press again when you are done.</p>` : '<p class="sm">Press once to start.</p>'}`}</div>` : ''}
      ${r.stage === 'edit' ? `${r.mode === 'voice' ? player('rec', r.text, lang, r.secs, 'your recording') : ''}<label class="field"><span>A name for it</span><input class="in" id="rec-title" data-in="rec.title" lang="${lang}" value="${h(r.title)}" maxlength="60" autocomplete="off"></label><label class="field"><span>${r.mode === 'voice' ? 'What we heard. Change anything that is wrong.' : 'Your words'}</span><textarea class="in" id="rec-text" data-in="rec.text" lang="${lang}" rows="5">${h(r.text)}</textarea></label>
        <div class="field"><span class="label">For whom?</span><div class="wrap" role="radiogroup" aria-label="For whom">${[['yard', 'A whole courtyard'], ['people', 'Some people'], ['me', 'Only me']].map(([k, w]) => `<button class="chip" role="radio" id="to-${k}" data-do="rec-to|${k}" aria-checked="${r.to === k}">${w}</button>`).join('')}</div></div>
        ${r.to !== 'me' ? `<div class="wrap" style="margin-top:12px" role="group" aria-label="Which courtyard">${myYards().map((g) => `<button class="chip" id="ry-${g}" data-do="rec-yard|${g}" aria-pressed="${S.g === g}">${h(S.yards[g].name)}</button>`).join('')}</div>` : ''}
        ${r.to === 'people' ? `<div class="who" style="margin-top:12px" role="group" aria-label="Who">${S.yards[S.g].members.filter((p) => p !== S.me).map((p) => `<button id="rp-${p}" data-do="rec-person|${p}" aria-pressed="${r.people.includes(p)}">${face(p)}${h(short(p))}</button>`).join('')}</div>` : ''}
        <div class="wrap" style="margin-top:22px">${btn(r.to === 'me' ? 'Keep it' : 'Share', 'rec-share', '', r.to === 'me' ? 'lock' : 'send', 'rec-share')}${r.mode === 'voice' ? btn('Record again', 'rec-again', 'q', 'mic') : ''}</div>` : ''}
      ${r.mode === 'voice' ? note('A simulated recording. Your microphone is not used, and the words that appear are a sample, not speech recognition.', 'mic') : ''}</div>`
  },
  journal() {
    const all = items(S.g)
    const show = all.filter((x) => S.kind === 'all' || (S.kind === 'moments' && x.kind === 'moment') || (S.kind === 'memories' && x.kind === 'memory') || (S.kind === 'activities' && !['moment', 'memory'].includes(x.kind)))
    return `<div class="screen"><h1>${t('Around the courtyard')}</h1>${yardPick('journal')}
      <div class="tabs" role="group" aria-label="What to show">${[['all', 'All'], ['moments', 'Moments'], ['memories', 'Memories'], ['activities', 'Activities']].map(([k, w]) => `<button id="k-${k}" data-do="kind|${k}" aria-pressed="${S.kind === k}">${t(w)}</button>`).join('')}</div>
      <div class="feed" id="feed">${feed(show) || '<p style="padding:18px 0">Nothing of this kind yet.</p>'}</div></div>`
  },
  item() {
    const it = S.items.find((x) => x.id === S.open)
    if (!it || !may(it)) return `<div class="screen narrow">${backTo()}<h1>There is nothing here</h1><p style="margin-top:8px">Either it is gone, or it is not for ${h(short(S.me))}.</p></div>`
    const y = S.yards[it.g]
    const meta = `<div class="rw" style="margin:14px 0">${it.by ? face(it.by) : `<span class="tile">${i('leaf')}</span>`}<div><b>${it.by ? h(who(it.by)) : h(y.name)}</b><div class="xs mu">${h(y.name)} · ${when(it.at)}${onlyLabel(it)}</div></div></div>`
    let body = ''
    if (it.kind === 'memory') {
      body = `<h1 lang="${it.lang}">${h(it.title)}</h1>${it.title_en && S.shown[it.id] ? `<p>${h(it.title_en)}</p>` : ''}${meta}${it.photo ? `<img src="${pic(`photo-${it.photo}`)}" alt="An old photo" style="width:100%;max-height:460px;object-fit:cover;border-radius:20px;filter:sepia(.5);margin-bottom:16px">` : ''}
        <p class="sm">Told in ${LANGS[it.lang][0]}${it.call ? ', on a simulated phone call' : ''}</p>${it.voice ? player(it.id, it.text, it.lang, it.voice, it.title) : ''}
        <p class="ink" lang="${it.lang}" style="font:400 1.1875rem/1.65 var(--serif);margin:8px 0">${h(it.text)}</p>
        ${it.en ? `${S.shown[it.id] ? `<div class="card" style="margin:12px 0"><p class="xs">In English</p><p class="ink">${h(it.en)}</p></div>` : ''}${link(S.shown[it.id] ? 'Hide the English' : 'Read it in English', `english|${it.id}`, 'globe', 'english')}` : ''}`
    } else if (it.kind === 'moment') body = `<h1>${h(it.text || 'A moment')}</h1>${meta}<img src="${pic(`photo-${it.photo}`)}" alt="${h(it.text)}" style="width:100%;max-height:64cqh;object-fit:cover;border-radius:22px">${it.voice ? player(`${it.id}v`, it.text || 'A voice caption', 'en', it.voice, 'the voice caption') : ''}`
    else if (it.kind === 'stage') body = `<h1>${saidLine(it)}</h1>${meta}<div class="mini scene" style="height:380px;border-radius:26px">${plant('item', `${y.species}-${it.stage}`)}</div><p style="margin:16px 0">${STAGES[it.stage]}: ${SPECIES[y.species].grows[it.stage].toLowerCase()}.</p>${btn('Plant details', 'go|details', 'q', 'leaf')}`
    else if (['joined', 'began'].includes(it.kind)) body = `<h1>${saidLine(it)}</h1>${meta}${btn(`Open ${h(y.name)}`, `yard|${it.g}`, 'q')}`
    else body = `<h1>${it.kind === 'talk' ? h(it.text) : saidLine(it)}</h1>${meta}${it.kind === 'talk' ? `<p class="sm">${h(who(it.by))} asked ${h(it.to === S.me ? 'you' : full(it.to))}, because of ${h(likeWord(it.like))}.</p>` : `${it.names ? `<div style="margin-bottom:12px">${faces(it.names)}</div>` : ''}<p class="ink">${h(it.text)}</p>${it.note ? `<p style="margin-top:8px">${h(it.note)}</p>` : ''}`}`
    return `<div class="screen narrow">${backTo()}${body}${['stage', 'joined', 'began'].includes(it.kind) ? '' : `<div style="margin-top:8px">${actsOf(it)}</div>${repliesOf(it)}`}</div>`
  },

  details() {
    const y = S.yards[S.g]
    const k = S.peek || y.species
    const own = k === y.species
    const at = stageOf(y)
    const n = S.stageAt >= 0 ? S.stageAt : own ? at : 4
    const p = SPECIES[k]
    const grown = items(S.g).filter((x) => x.kind === 'stage')
    return `<div class="screen">${yardPick('plant-of')}<div class="cols split" style="margin-top:22px"><div><div class="mini scene" style="height:clamp(300px,50cqh,520px);border-radius:26px">${plant('details', own && n === at && S.stageAt < 0 ? shot(y) : `${k}-${n}`)}</div>
        <div class="stages" style="margin-top:12px" role="group" aria-label="See each stage">${STAGES.map((s, m) => `<button id="stage-${m}" data-do="stage|${m}" aria-pressed="${n === m}" class="${own && m > at ? 'later' : ''}">${mini(`${k}-${m}`)}${t(s)}</button>`).join('')}</div><p class="sm" style="margin-top:6px">${S.stageAt >= 0 || !own ? `A look at the ${STAGES[n].toLowerCase()} stage: ${p.grows[n].toLowerCase()}.` : `${h(y.name)} is here: ${p.grows[at].toLowerCase()}.`}</p></div>
      <div><h1>${p.name}</h1><p><i>${p.latin}</i></p><p class="ink" style="margin:12px 0">${p.why}</p>
        ${own ? `${meter(y)}<div class="rw" style="margin-top:16px"><span class="tile">${i('leaf')}</span><div><span class="sm mu">Stage</span><b style="display:block">${t(STAGES[at])}</b></div><div style="margin-left:26px"><span class="sm mu">How it looks</span><b style="display:block">${FRESH[y.vit]}</b></div></div>` : note(`${h(y.name)} grows a ${SPECIES[y.species].name}. This is only a look.`)}
        <div class="rw" style="margin-top:16px"><span class="tile" style="background:#d3b0ec;color:#2a1238">${i('heart')}</span><div><span class="sm mu">When it flourishes</span><b style="display:block">${p.mile}</b></div></div>
        <div class="sec"><h2>How others differ</h2></div><div class="wrap">${Object.entries(SPECIES).map(([key, s]) => `<button class="chip" id="peek-${key}" data-do="peek|${key}" aria-pressed="${k === key}">${s.name}</button>`).join('')}</div><p class="sm" style="margin-top:12px">${{ spider: 'It does not flower like a Tulsi. It sends little plants of its own out on long stems.', pothos: 'No flowers here either. Its vines grow longer, and spill over the pot.', tulsi: 'Its purple spikes are the sign that it is flourishing.', prayer: 'Its sign is quieter: every leaf lifts at once.', peperomia: 'It fills out instead of flowering, until the pot is one round crown.', hibiscus: 'The showy one: one large red flower after another.' }[k]}</p>
        ${own ? `<div class="sec"><h2>Growth so far</h2></div>${grown.map((x) => `<div class="line" style="min-height:52px"><span class="tile">${i('leaf')}</span><span class="g"><b>${STAGES[x.stage]}</b><span class="sm mu" style="display:block">${when(x.at)}</span></span></div>`).join('') || '<p class="sm">It has just been planted. Its first leaves come with the first thing you do together.</p>'}<p class="sm" style="margin-top:8px">What has grown stays grown. Quiet weeks only change how fresh it looks.</p>${link('See what quiet days do', 'go|vitality', 'drop')}` : ''}</div></div></div>`
  },
  vitality() {
    const y = S.yards[S.g]
    const n = Math.max(1, stageOf(y))
    const look = S.vit === 'back' ? ['sleeping', 'quiet', 'active'][S.back] : S.vit
    const src = `${y.species}-${n}${look === 'active' ? '' : `-${look}`}`
    const words = { active: ['Fresh', 'People have been around. The leaves are full and green.'], quiet: ['A little quiet', 'Three quiet days. A few leaf edges begin to dry. One missed day changes nothing.'], sleeping: ['Resting', 'A week of quiet. More leaves have dried, and the plant stands exactly as tall as before.'], back: [['Someone came by', 'The first new thing in a while. It does not turn green at once.'], ['Coming back', 'A few good days. New green is showing among the dry leaves.'], ['Itself again', 'A good week. The leaves are fresh, and nothing that grew was ever lost.']][S.back] }[S.vit]
    return `<div class="screen"><div class="cols split"><div class="mini scene" data-rain="vit" style="height:clamp(320px,56cqh,560px);border-radius:26px">${plant('vit', src)}</div><div><h1>${words[0]}</h1><p class="ink" style="margin:10px 0 6px" aria-live="polite">${words[1]}</p><p class="sm">${SPECIES[y.species].name} · ${STAGES[n]}, whatever happens here.</p>
      <div class="card" style="margin-top:22px"><span class="tag">Demonstration controls</span><p class="sm" style="margin:10px 0 12px">These change the picture on this page only. In the app, the days decide.</p><div class="wrap">${[['active', 'Active'], ['quiet', 'Quiet'], ['sleeping', 'Sleeping'], ['back', 'Returning after inactivity']].map(([k, w]) => `<button class="chip" id="v-${k}" data-do="vit|${k}" aria-pressed="${S.vit === k}">${w}</button>`).join('')}</div>${S.vit === 'back' ? `<div style="margin-top:14px">${S.back < 2 ? btn('Another good day', 'good-day', '', 'drop', 'good-day') : link('Watch it again', 'vit|back', 'flip')}</div>` : ''}</div>
      <p class="sm" style="margin-top:16px">Koodu never says who was away. It never dies, and it never goes back a stage.</p><div class="field"><span class="label">Try another courtyard’s plant</span><div class="wrap">${myYards().map((g) => `<button class="chip" id="vy-${g}" data-do="vit-of|${g}" aria-pressed="${S.g === g}">${SPECIES[S.yards[g].species].name}</button>`).join('')}</div></div></div></div></div>`
  },

  games() {
    const g = S.game
    const right = THROW.right.test(g.guess)
    return `<div class="screen"><h1>Throwback Detective</h1><p style="margin:8px 0 20px">Amma hid an old photo. ${THROW.ask}</p><div class="cols split"><div><div class="old b${g.open ? 3 : g.clues - 1}"><img src="${pic(`photo-${THROW.photo}`)}" alt="${g.open ? 'An old house with a long verandah and a tulsi by the steps' : 'An old photo, still blurred'}"></div><p class="xs mu" style="margin-top:8px">${g.open ? 'Added by Amma Revathi' : 'Each clue makes it a little clearer.'}</p></div>
      <div><ol>${THROW.clues.slice(0, g.clues).map((c, n) => `<li class="clue arrive"><span class="num">${n + 1}</span><span class="g">${c}</span></li>`).join('')}</ol>
        ${g.clues < 3 && !g.sent ? link(`Another clue (${3 - g.clues} left)`, 'clue', 'find', 'clue') : ''}
        ${g.sent ? `<div class="sec"><h2>What everyone thinks</h2></div>${[[S.me, g.guess], ...THROW.others.filter(([p]) => p !== S.me)].map(([p, w]) => `<div class="line" style="min-height:54px">${face(p)}<span class="g"><b>${h(who(p))}</b><span class="mu" style="display:block">${h(w)}</span></span>${g.open && THROW.right.test(w) ? `<span class="go-c" aria-label="Right">${i('chk')}</span>` : ''}</div>`).join('')}
          ${g.open ? `<div class="card arrive" style="margin-top:14px"><p class="sm">The answer</p><h2 style="font:400 1.5rem/1.25 var(--serif)">${THROW.answer}</h2><p style="margin-top:8px">${right ? 'You knew it. ' : ''}${right ? 'So did Ananya.' : 'Ananya knew it. She has heard the well story many times.'}</p></div><div class="wrap" style="margin-top:16px">${g.shared ? btn('See it in the journal', `item|${g.shared}`, 'q', 'path', 'game-seen') : myYards().includes('family') ? btn('Share the result', 'game-share', '', 'users', 'game-share') : ''}${btn('Play again', 'game-again', 'q', 'flip')}</div>` : `<div style="margin-top:16px">${btn('Reveal the answer', 'reveal', '', 'find', 'reveal')}</div>`}`
        : `<form data-go="guess" style="margin-top:14px"><label class="field" style="margin-top:0"><span>Your guess</span><input class="in" id="guess" data-in="game.guess" value="${h(g.guess)}" placeholder="Whose house, and where?" maxlength="80" autocomplete="off"></label><button class="bt wide" id="send-guess" style="margin-top:12px">Send my guess</button></form><p class="sm" style="margin-top:10px">You see the others’ guesses after yours.</p>`}</div></div>
      <div class="sec" style="margin-top:44px"><h2>Other games to play together</h2></div><div style="max-width:640px">${Object.entries(SMALL_GAMES).map(([k, [name, sub, ask, picks, ok]]) => `<div><button class="line" id="g-${k}" data-do="small|${k}" aria-expanded="${S.small === k}"><span class="tile">${i('dice')}</span><span class="g"><b>${name}</b><span class="sm mu" style="display:block">${sub}</span></span><svg class="i" viewBox="0 0 24 24" aria-hidden="true" style="rotate:${S.small === k ? '-90deg' : '90deg'}">${ICONS.go}</svg></button>${S.small === k ? `<div style="padding:4px 0 20px 58px"><p class="ink" style="${k === 'film' ? 'font-size:1.875rem' : ''}">${ask}</p><div class="wrap" style="margin-top:12px">${picks.map((x, n) => `<button class="chip" id="sg-${n}" data-do="small-pick|${n}" aria-pressed="${S.smallPick === n}">${x}</button>`).join('')}</div>${S.smallPick >= 0 ? `<p class="${S.smallPick === ok ? 'go-c' : ''}" style="margin-top:12px" role="status">${S.smallPick === ok ? 'That’s it.' : `Not quite. It was: ${picks[ok]}.`}</p>` : ''}</div>` : ''}</div>`).join('')}</div></div>`
  },
  call() {
    const r = S.ring
    const lines = CALLS[r.lang]
    const p = r.who
    const live = S.ringing || r.sent
    return `<div class="screen"><h1>${t('Call a grandparent')}</h1><p style="margin:8px 0 0">For the people who would rather pick up a phone. Koodu rings, asks one question, and brings the answer home.</p>${note('This is a simulation. No phone rings, no number is asked for, and no calling service is connected.', 'call')}
      <div class="cols split" style="margin-top:22px"><div><span class="label">Who shall we call?</span><div class="who" style="grid-template-columns:repeat(2,minmax(0,150px))" role="radiogroup" aria-label="Who">${['thatha', 'paati'].map((x) => `<button role="radio" id="ring-${x}" data-do="ring-who|${x}" aria-checked="${p === x}">${face(x)}${PEOPLE[x][0]}</button>`).join('')}</div>
        <div class="field"><span class="label">In which language?</span><div class="wrap" role="radiogroup" aria-label="Language">${Object.entries(LANGS).map(([k, [, own]]) => `<button class="chip" role="radio" lang="${k}" id="cl-${k}" data-do="ring-lang|${k}" aria-checked="${r.lang === k}">${own}</button>`).join('')}</div></div>
        <label class="field"><span>A good time to ring</span><input class="in" type="time" id="ring-time" data-in="ring.time" data-live value="${h(r.time)}" min="09:00" max="20:00" style="max-width:190px"></label>
        <div class="field"><span class="label">Did you ask ${short(p)}, and is it a yes?</span><div class="wrap" role="radiogroup" aria-label="Consent"><button class="chip" role="radio" id="ok-yes" data-do="ring-ok|yes" aria-checked="${r.ok === 'yes'}">Yes, happy to be called</button><button class="chip" role="radio" id="ok-no" data-do="ring-ok|no" aria-checked="${r.ok === 'no'}">Not yet</button></div><p class="sm" style="margin-top:10px">${r.ok === 'no' ? 'Then nothing will ring. Ask in person first.' : 'Without a yes, nothing rings. A no is never asked twice.'}</p></div></div>
      <div class="phone">${face(p)}<b style="font:400 1.5rem/1.2 var(--serif)">${PEOPLE[p][0]}</b><p class="sm">${S.ringing ? (r.line < 0 ? 'Ringing…' : 'On the call') : r.sent ? 'The call is over' : `Every day at ${clock(new Date(2026, 0, 1, ...(r.time || '18:30').split(':')).getTime())}, in ${LANGS[r.lang][0]}`}</p>
        ${live && r.line >= 0 ? `<ul class="talk" aria-live="polite">${lines.slice(0, r.line + 1).map(([w, own, en]) => `<li class="${w === 't' ? 'them' : ''}"><small>${w === 't' ? short(p) : 'Koodu'}</small><span lang="${r.lang}">${own}</span>${en ? `<small>${en}</small>` : ''}</li>`).join('')}</ul>` : S.ringing ? '' : `<div class="talk"><p class="sm">First, Koodu says who is calling and why. Then:</p><p class="ink">“${lines[2][2] ?? lines[2][1]}”</p></div>`}
        ${S.ringing ? btn('End the call', 'hangup', 'clay', 'end', 'hangup') : r.sent ? `<div class="arrive" style="text-align:start"><b>The family has the answer</b>${player('ring', lines[3][1], r.lang, 14, `${short(p)}’s answer`)}<div class="wrap">${btn('See it in Namma Veedu', `item|${r.item}`, '', 'path', 'ring-seen')}${btn('Try another call', 'ring-again', 'q')}</div></div>` : `<button class="bt" id="ring" data-do="ring" ${r.ok === 'yes' ? '' : 'aria-disabled="true"'}>${i('call')}Simulate the call</button>`}</div></div></div>`
  },
  wrap() {
    const all = slides()
    const n = Math.min(S.slide, all.length - 1)
    const x = all[n]
    const y = S.yards[S.g]
    return `<div class="screen"><h1>Weekly wrap</h1>${yardPick('wrap-of')}<div style="max-width:560px;margin:20px auto 0"><section class="film ${x.cls ?? ''}" aria-roledescription="slide" aria-label="${n + 1} of ${all.length}">${x.photo ? `<img src="${pic(`photo-${x.photo}`)}" alt="">` : ''}${x.plant ? plant('wrap', shot(y, 'active')) : ''}<div class="ticks" aria-hidden="true">${all.map((_, k) => `<i class="${k <= n ? 'on' : ''}"></i>`).join('')}</div><div class="words" aria-live="polite"><span class="sm">${x.small}</span>${x.num ? `<div class="num2">${x.num}</div>` : `<h2 lang="${x.lang ?? 'en'}">${x.big}</h2>`}<p class="ink">${x.words}</p>${player('wrap', x.say, 'en', length(x.say), 'the narration')}</div></section>
      <div class="rw" style="justify-content:space-between;margin-top:14px"><button class="bt q" id="slide-back" data-do="slide|-1" ${n ? '' : 'aria-disabled="true"'}>Previous</button><span class="sm mu">${n + 1} of ${all.length}</span>${n < all.length - 1 ? btn('Next', 'slide|1', '', '', 'slide-next') : btn('Back to the courtyard', `yard|${S.g}`, '', '', 'slide-end')}</div>${note('Put together from the sample courtyard for this demo. The narration is a sample too, read by your own device if it has a voice.')}</div></div>`
  },
  profile() {
    const best = near().map((p) => [p, shared(S.me, p)]).filter(([, x]) => x.length).slice(0, 3)
    return `<div class="screen"><div class="rw" style="gap:18px">${face(S.me).replace('class="face"', 'class="face" style="width:76px;height:76px"')}<div><h1>${h(full(S.me))}</h1><p class="sm">${sum(myYards().length, 'courtyard', 'courtyards')}</p></div></div>
      <div class="cols split" style="margin-top:8px"><div>${S.me === 'meera' ? `<label class="field"><span>What should people call you?</span><input class="in" id="my-name" data-in="name" data-live value="${h(S.name)}" maxlength="24" autocomplete="off"></label>` : ''}
        <div class="field"><span class="label">${t('Language')}</span><div class="wrap" role="radiogroup" aria-label="Language">${Object.entries(LANGS).map(([k, [, own]]) => `<button class="chip" role="radio" lang="${k}" id="pl-${k}" data-do="lang|${k}" aria-checked="${S.lang === k}">${own}</button>`).join('')}</div></div>
        <div class="field"><span class="label">What you enjoy</span>${chips([...LIKES, ...S.likes[S.me].filter((x) => !LIKES.includes(x))], S.likes[S.me], 'like')}</div>
        <div class="card" style="margin-top:18px" aria-live="polite" id="recs"><b>Koodu would suggest</b>${best.length ? best.map(([p, x]) => `<button class="line" data-do="connect|${p}">${face(p)}<span class="g"><b>${h(short(p))}</b><span class="sm mu" style="display:block">You both enjoy ${h(list(x.map(likeWord)))}</span></span>${i('go')}</button>`).join('') : '<p class="sm" style="margin-top:6px">Nobody close to you has picked the same things yet. Choose another, and look again.</p>'}</div></div>
      <div><div class="sec"><h2>Notes from Koodu</h2></div>${toggle('Replies', 'When someone answers you', S.notify.replies, 'toggle|replies', 'n-replies')}${toggle('New moments', '', S.notify.moments, 'toggle|moments', 'n-moments')}${toggle('Today’s quest', 'Once a day, at a quiet hour', S.notify.quest, 'toggle|quest', 'n-quest')}${toggle('Weekly wrap', '', S.notify.wrap, 'toggle|wrap', 'n-wrap')}
        <div class="sec"><h2>Privacy</h2></div>${S.me === 'meera' ? toggle('Let people see what I enjoy', S.showLikes ? 'Used to find something in common' : 'Hidden. Others see nothing, and get no match with you', S.showLikes, 'toggle|showLikes', 'n-likes') : ''}${toggle('Read aloud with my device’s voice', 'Only if this device has one of its own', S.sound, 'sound', 'n-sound')}<p class="sm" style="margin-top:12px">Koodu never shows who opened, skipped or missed something.</p>
        <div class="sec"><h2>Your courtyards</h2></div>${myYards().map((g) => `<button class="line" data-do="yard|${g}">${mini(shot(S.yards[g]), 'width:46px;height:54px;border-radius:12px')}<span class="g"><b>${h(S.yards[g].name)}</b><span class="sm mu" style="display:block">${h(S.yards[g].type)} · ${sum(S.yards[g].members.length, 'person', 'people')}</span></span>${i('go')}</button>`).join('')}
        <div style="margin-top:20px">${btn('Reset demo', 'ask-reset', 'q', 'flip', 'reset-demo')}</div></div></div></div>`
  },
  end: () => `<div class="screen"><div class="cols split"><div class="mini scene" style="height:clamp(300px,54cqh,540px);border-radius:26px">${plant('yard-family', shot(S.yards.family))}</div><div style="align-self:center"><h1>That is Koodu.</h1><p style="margin:12px 0 18px" class="ink">A place for the people you would miss. You shared ${sum(S.items.filter((x) => String(x.id).startsWith('n')).length, 'thing', 'things')} along the way, and Namma Veedu’s Tulsi is ${STAGES[stageOf(S.yards.family)].toLowerCase()}.</p><p class="sm">Everything here was sample data. The app itself lives in the web and server folders of the project.</p><div class="wrap" style="margin-top:22px">${btn('Keep exploring', 'explore', '', '', 'end-explore')}${btn('Start over', 'play', 'q', 'flip', 'start-over')}${btn('Demo’s first page', 'landing', 'q')}</div></div></div></div>`,
}
const said = (x) => `<div class="card"><div class="rw">${face(x.who)}<div><b>${h(full(x.who))}</b><div class="xs mu">${when(x.reply.at)}${x.reply.voice ? ' · by voice' : ''}</div></div></div>${x.reply.voice ? player('said', x.reply.text, 'en', x.reply.voice, `the answer from ${short(x.who)}`) : ''}<p class="ink" style="margin-top:12px;font:400 1.25rem/1.5 var(--serif)">${h(x.reply.text)}</p></div>`
const questPick = () => `<div class="sec"><h2>Quests in your other courtyards</h2></div><div style="max-width:640px">${myYards().filter((g) => g !== S.g).map((g) => line(S.done[g] ? 'chk' : 'leaf', QUESTS[g].title, `${h(S.yards[g].name)}${S.done[g] ? ' · done' : ''}`, `quest|${g}`, `q-${g}`)).join('') || '<p class="sm">You have only this one.</p>'}</div>`
function shooting() {
  const s = S.shoot
  const src = pic(`photo-${SCENES[s.n]}`)
  const shut = `<button class="back" data-do="shoot-off">${i('x')}Leave the camera</button>`
  if (s.at === 'finder') return `<div class="screen narrow">${shut}<h1 class="vh">Take a moment</h1><div class="finder"><img src="${src}" alt="A sample scene"><span class="tag" style="position:absolute;top:14px;left:14px;background:#0c1712c9">Sample scene, no camera is used</span></div><div class="cam"><button class="rnd" data-do="scene|-1" aria-label="Previous scene">${i('back')}</button><button class="shutter" id="shutter" data-do="snapit" aria-label="Take the photo"></button><button class="rnd" style="margin-left:auto" data-do="scene|1" id="next-scene" aria-label="Next scene">${i('go')}</button></div></div>`
  if (s.at === 'look') return `<div class="screen narrow">${shut}<h1>How is this?</h1><div class="cols split" style="margin-top:14px;gap:20px"><img src="${src}" alt="Your photo" style="width:100%;max-height:52cqh;object-fit:cover;border-radius:22px"><div>
      <div class="wrap" role="radiogroup" aria-label="What kind"><button class="chip" role="radio" id="as-moment" data-do="kindof|moment" aria-checked="${s.kind === 'moment'}">Moment</button><button class="chip" role="radio" id="as-snap" data-do="kindof|snap" aria-checked="${s.kind === 'snap'}">Snap</button></div><p class="sm" style="margin-top:8px">${s.kind === 'moment' ? 'A moment stays in the courtyards you choose.' : 'A snap opens once for each person, in one courtyard, and is gone.'}</p>
      <label class="field"><span>A few words, if you like</span><input class="in" id="caption" data-in="shoot.text" value="${h(s.text)}" maxlength="90" placeholder="What is going on here?" autocomplete="off"></label>
      <div class="field">${S.rec.stage === 'on' ? `<div class="rw"><button class="rec sml on" id="cap-voice" data-do="cap-voice" aria-label="Stop recording"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><rect x="7" y="7" width="10" height="10" rx="2" fill="currentColor"/></svg></button><span class="clock" style="font-size:1.375rem;margin:0">0:00</span>${liveBars}</div>` : s.voice ? `${player('cap', s.text || 'A voice caption', 'en', s.voice, 'your voice caption')}${link('Take the voice off', 'cap-off', 'x')}` : link('Add a voice caption', 'cap-voice', 'mic', 'cap-voice')}<p class="xs mu">Pretend recording, your microphone stays off.</p></div>
      <div class="wrap" style="margin-top:18px">${btn('Next: who sees it', 'pickers', '', '', 'to-who')}${btn('Take another', 'again', 'q')}</div></div></div></div>`
  if (s.at === 'who') return `<div class="screen narrow">${shut}<h1>Who sees it?</h1><p style="margin:8px 0 16px">${s.kind === 'snap' ? 'One courtyard. Each person can open it once.' : 'Nothing is chosen for you. Pick one or more.'}</p>${myYards().map((g) => `<button class="line" role="${s.kind === 'snap' ? 'radio' : 'checkbox'}" id="send-${g}" aria-checked="${s.to.includes(g)}" data-do="to|${g}">${mini(shot(S.yards[g]), 'width:52px;height:60px;border-radius:13px')}<span class="g"><b>${h(S.yards[g].name)}</b><span class="sm mu" style="display:block">${sum(S.yards[g].members.length - 1, 'other person', 'other people')}</span></span><span class="num" style="${s.to.includes(g) ? 'background:var(--go);color:var(--dk)' : ''}">${s.to.includes(g) ? i('chk') : ''}</span></button>`).join('')}<div style="margin-top:20px"><button class="bt wide" id="send-moment" data-do="send-moment" ${s.to.length ? '' : 'aria-disabled="true"'}>${i('send')}Share ${s.kind === 'snap' ? 'snap' : 'moment'}</button></div></div>`
  const it = S.items.find((x) => x.id === s.id)
  return `<div class="screen narrow"><h1>${s.kind === 'snap' ? 'Snap sent.' : 'Shared.'}</h1><p style="margin:8px 0 14px">${s.kind === 'snap' ? `Everyone in ${h(S.yards[s.to[0]].name)} can open it once. You will not be told who did.` : `Only ${h(list(s.to.map((g) => S.yards[g].name)))} can see it.`}</p>${it ? entry(it, { where: true }) : `<img src="${src}" alt="Your snap" style="width:100%;max-height:46cqh;object-fit:cover;border-radius:22px;filter:brightness(.7)">`}<div class="wrap" style="margin-top:18px">${it ? btn('See it in the journal', `journal|${s.to[0]}`, '', 'path', 'moment-journal') : ''}${btn('Back to moments', 'shoot-off', 'q', '', 'shoot-done')}${s.for ? btn('Back to the quest', `quest|${s.for}`, 'q', 'leaf', 'moment-quest') : ''}</div></div>`
}

Object.assign(DO, {
  away() { S.shown.away = !S.shown.away; draw() },
  more() { S.shown.more = true; draw() },
  'plant-of'(g) { Object.assign(S, { g, peek: '', stageAt: -1 }); draw() },
  'vit-of'(g) { S.g = g; draw() },
  'ring-again'() { Object.assign(S.ring, { line: -1, sent: false }); draw() },
  'demo-talk'() { S.me = 'meera'; S.who = 'thatha'; S.topic = 0; if (!S.likes.meera.includes('Cricket')) S.likes.meera.push('Cricket'); while (topicNow().like !== 'Cricket' && S.topic < 20) S.topic += 1; startTalk(topicNow(), false) },
})

const DIALOGS = {
  tools: () => `<div class="dlg">${dlgTop('Demo tools')}<p class="sm">See it as someone else. The app has no such switch.</p><div class="who" style="margin-top:10px">${Object.keys(PERSONAS).map((p) => `<button id="as-${p}" data-do="as|${p}" aria-pressed="${S.me === p}">${face(p)}${h(short(p))}</button>`).join('')}</div>
    <div class="sec" style="margin-top:20px"><h2>Every screen</h2></div><nav class="jump" aria-label="Jump to a screen">${jumps()}</nav>
    <div class="wrap" style="margin-top:18px">${btn('Demo’s first page', 'landing-x', 'q')}${btn('Explore', 'explore-x', 'q')}${btn('Reset demo', 'ask-reset', 'q', 'flip', 'tools-reset')}</div></div>`,
  reset: () => `<div class="dlg">${dlgTop('Start again?')}<p>Everything you made in this demo is forgotten, and the sample people go back to how they were.</p><div class="wrap" style="margin-top:20px">${btn('Reset demo', 'reset', 'clay', '', 'reset-yes')}${btn('Keep it', 'hide', 'q')}</div></div>`,
  yards: () => `<div class="dlg">${dlgTop('Go to')}${myYards().map((g) => `<button class="line" id="to-yard-${g}" data-do="yard|${g}">${mini(shot(S.yards[g]), 'width:52px;height:60px;border-radius:13px')}<span class="g"><b>${h(S.yards[g].name)}</b><span class="sm mu" style="display:block">${stageWord(S.yards[g])}</span></span>${S.g === g ? i('chk') : ''}</button>`).join('')}</div>`,
  invite: () => `<div class="dlg">${dlgTop('Ask people in')}<p class="sm">Tap a sample person, and they join.</p><div class="who" style="margin-top:12px">${['arjun', 'ananya', 'karthik', 'rohit', 'sneha', 'priya', 'nithin', 'anu'].map((p) => `<button id="inv-${p}" data-do="invite-one|${p}" aria-pressed="${S.yards.mine.members.includes(p)}">${face(p)}${h(short(p))}${S.yards.mine.members.includes(p) ? '<span class="xs go-c">Joined</span>' : ''}</button>`).join('')}</div><div style="margin-top:16px">${btn('Done', 'hide', 'wide')}</div></div>`,
  viewer({ ids, n }) {
    const it = S.items.find((x) => x.id === ids[n])
    return `<div class="viewer"><div class="dlg" style="padding-bottom:0">${dlgTop(h(S.yards[it.g].name))}</div><img class="full" src="${pic(`photo-${it.photo}`)}" alt="${h(it.text) || 'A photo'}"><div class="dlg"><div class="rw">${face(it.by)}<div class="g"><b>${h(who(it.by))}</b><div class="xs mu">${when(it.at)}</div></div>${ids.length > 1 ? `<span class="sm mu">${n + 1} of ${ids.length}</span>` : ''}</div><p class="ink" style="margin-top:12px">${h(it.text)}</p>${it.voice ? player(`${it.id}w`, it.text || 'A voice caption', 'en', it.voice, 'the voice caption') : ''}${actsOf(it).replace(/id="(love|laugh|rep)-/g, 'id="v$1-')}${repliesOf(it)}
      ${ids.length > 1 ? `<div class="rw" style="justify-content:space-between;margin-top:12px"><button class="bt q" id="turn-back" data-do="turn|-1" ${n ? '' : 'aria-disabled="true"'}>Previous</button>${btn(n < ids.length - 1 ? 'Next' : 'That’s all', 'turn|1', '', '', 'turn-next')}</div>` : ''}</div></div>`
  },
  snap: (g) => `<div class="viewer"><div class="dlg" style="padding-bottom:0">${dlgTop(`A snap from ${h(full(SNAPS[g][0]))}`)}</div><img class="full" src="${pic(`photo-${SNAPS[g][1]}`)}" alt="${h(SNAPS[g][2])}"><div class="dlg"><p class="ink">${h(SNAPS[g][2])}</p><p class="sm" style="margin:6px 0 16px">When you close this, it is gone.</p>${btn('Close it', 'hide', 'wide', '', 'snap-close')}</div></div>`,
}
DO['landing-x'] = () => { hide(); DO.landing() }
DO['explore-x'] = () => { hide(); DO.explore() }
