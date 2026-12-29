/**
 * The guided demo: which stops there are, and where the visitor is. A step points at one
 * thing on the screen and is over when what it asked for has happened, however that came
 * about. Kept in this browser only, so a reload goes on where it was.
 */
import { useSyncExternalStore } from 'react'

export const $ = (css: string) => {
  const all = [...document.querySelectorAll<HTMLElement>(css)]
  return all.find((one) => one.offsetParent !== null || one.getClientRects().length > 0)
}
const id = (name: string) => `[data-testid="${name}"]`
const at = (path: RegExp) => path.test(location.pathname)

export type Step = {
  id: string
  /** Where the thing is. `g` is the family. */
  path: (g: string) => string
  /** What glows, and what "Show me" taps. */
  target?: (g: string) => string
  /** It has happened. A step without this one has a Next button. */
  done?: () => boolean
  /** Without this on the screen the step makes no sense: back to the first step of `from`. */
  needs?: string
  from?: string
  /** "Next" moves the sample clock first. */
  advance?: 'next_day' | 'saturday'
  /** A story of several pages: the target is the page turner, so it does not glow. */
  pages?: boolean
  /** The visitor is the grandmother here. */
  paati?: boolean
}

const yard = (g: string) => `/g/${g}`
const ajji = (g: string) => `/g/${g}/ajji`
const share = (g: string) => `/moments/new?g=${g}`
const CALL = 'dialog.elder-call'

export const STOPS: { id: string; steps: Step[] }[] = [
  {
    id: 'courtyard',
    steps: [
      { id: 'home', path: () => '/', target: (g) => `${id('core.group')}[data-id="${g}"]`, done: () => at(/^\/g\/[^/]+$/) },
      { id: 'plant', path: yard, target: () => id('plant.tile') },
    ],
  },
  {
    id: 'scene',
    steps: [
      { id: 'moments', path: () => '/', target: () => id('dock.moments'), done: () => at(/^\/moments/) },
      { id: 'open', path: () => '/moments', target: () => id('moments.pile'), done: () => !!$(id('moments.viewer')) },
      { id: 'love', path: () => '/moments', target: () => id('moments.love'), needs: id('moments.viewer'), from: 'open' },
    ],
  },
  {
    id: 'share',
    steps: [
      { id: 'share', path: yard, target: () => id('courtyard.moment'), done: () => at(/^\/moments\/new$/) },
      { id: 'photo', path: share, target: () => id('demo.photo'), done: () => !!$('.moments-preview') },
      { id: 'words', path: share, target: () => id('moments.next'), done: () => !!$(id('moments.share')), needs: '.moments-preview', from: 'photo' },
      { id: 'send', path: share, target: () => id('moments.share'), done: () => !!$(id('moments.done')), needs: id('moments.share'), from: 'photo' },
      { id: 'sent', path: yard, target: () => id('moments.see-plant'), done: () => at(/^\/g\/[^/]+$/) },
    ],
  },
  {
    id: 'call',
    steps: [
      { id: 'people', path: yard, target: () => id('courtyard.settings'), done: () => at(/^\/g\/[^/]+\/people$/) },
      { id: 'tile', path: (g) => `/g/${g}/people`, target: () => id('elder.tile'), done: () => at(/\/ajji$/) },
      { id: 'play', path: ajji, target: () => id('elder.play'), done: () => !!$(CALL) },
      { id: 'answer', path: ajji, target: () => id('elder.answer'), done: () => !!$(CALL) && !$(id('elder.answer')), needs: CALL, from: 'play', paati: true },
      { id: 'speak', path: ajji, done: () => !!$(id('elder.back')), needs: CALL, from: 'play', paati: true },
      { id: 'back', path: ajji, target: () => id('elder.back'), done: () => !$(CALL), paati: true },
      { id: 'note', path: ajji },
    ],
  },
  {
    id: 'echo',
    steps: [
      { id: 'echoes', path: () => '/', target: () => id('dock.memories'), done: () => at(/^\/memories/) },
      { id: 'echo', path: (g) => `/memories?g=${g}`, target: () => id('memories.card'), done: () => at(/^\/memories\/[^/]+/) },
      { id: 'read', path: (g) => `/memories?g=${g}`, target: () => '.words-do', needs: '.words', from: 'echo' },
    ],
  },
  {
    id: 'ask',
    steps: [
      { id: 'ask', path: (g) => `/memories?g=${g}`, target: () => id('memories.ask'), done: () => at(/^\/ask/) },
      { id: 'agree', path: (g) => `/ask?g=${g}`, target: () => id('agree.yes'), done: () => !!$(id('ask.try')) && !$(id('agree')) },
      { id: 'try', path: (g) => `/ask?g=${g}`, target: () => id('ask.try'), done: () => !!$(id('ask.answer')) },
      { id: 'source', path: (g) => `/ask?g=${g}`, target: () => id('ask.source') },
      // The knowledge graph behind the answer: a person, a link, and the words it was read from.
      { id: 'map', path: (g) => `/map?g=${g}`, done: () => at(/^\/map/) },
      { id: 'person', path: (g) => `/map?g=${g}`, target: () => '.fam-node[data-most]', done: () => at(/^\/map\/[^/]+/) },
      { id: 'fact', path: (g) => `/map?g=${g}`, target: () => `${id('ask.fact')} summary`, done: () => !!$('.ask-fact[open]'), needs: id('ask.name'), from: 'person' },
      { id: 'quote', path: (g) => `/map?g=${g}`, target: () => `.ask-fact[open] ${id('ask.source')}`, needs: id('ask.name'), from: 'person' },
    ],
  },
  {
    id: 'group',
    steps: [
      { id: 'ring', path: yard, target: () => id('calls.tile'), done: () => !!$(id('calls.screen')) },
      { id: 'talk', path: yard, target: () => id('calls.leave'), done: () => !$(id('calls.screen')) },
    ],
  },
  {
    id: 'game',
    steps: [
      { id: 'game', path: (g) => `/play?g=${g}`, target: () => id('play.game'), done: () => at(/^\/play\/(?!new)[^/]+/) },
      { id: 'guess', path: (g) => `/play?g=${g}`, target: () => id('play.clue') },
    ],
  },
  {
    id: 'quest',
    steps: [
      { id: 'quest', path: yard, target: () => `${id('today.quest')}, button${id('quest.card')}, ${id('quest.card')} .bt`, done: () => at(/^\/quest\//) },
      // The sample people always do theirs. The plant grows overnight only if the visitor does too.
      { id: 'did', path: (g) => `/quest/${g}`, target: () => id('quest.done'), done: () => !!$(id('quest.home')) },
      { id: 'night', path: yard, advance: 'next_day' },
      { id: 'grown', path: yard },
    ],
  },
  {
    id: 'wrap',
    steps: [
      { id: 'week', path: yard, advance: 'saturday' },
      { id: 'wrap', path: (g) => `/g/${g}/wrapped`, target: () => id('wrapped.next'), done: () => !at(/\/wrapped/), pages: true },
    ],
  },
]

/** `ask`: the opening question. `end`: the last screen. `off`: exploring alone. */
export type Mode = 'ask' | 'full' | 'short' | 'call' | 'end' | 'off'
export const PLANS: Partial<Record<Mode, string[]>> = {
  full: STOPS.map((stop) => stop.id),
  short: ['courtyard', 'share', 'call', 'ask'],
  call: ['call'],
}

export type Where = { me: string; mode: Mode; plan: Mode; stop: string; step: number; seen: string[]; small: boolean }
const KEY = 'koodu_guide'
const START: Where = { me: '', mode: 'ask', plan: 'full', stop: 'courtyard', step: 0, seen: [], small: false }
/** First-visit cards and tips of the app, and its question about notifications: not in a tour. */
const QUIET = ['koodu_tour_seen', 'koodu_push_asked', ...['courtyard', 'moments', 'memories', 'wraps'].map((tip) => `koodu_tip_${tip}`)]

const read = (): Where => {
  try {
    return { ...START, ...(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Where>) }
  } catch {
    return START
  }
}
let where = read()
const listeners = new Set<() => void>()

export const guide = {
  get: () => where,
  set(change: Partial<Where>) {
    where = { ...where, ...change }
    localStorage.setItem(KEY, JSON.stringify(where))
    listeners.forEach((listener) => listener())
  },
  /** Another sandbox begins with the question again. */
  own(me: string) {
    if (where.me !== me) guide.set({ ...START, me })
  },
  quiet: () => QUIET.forEach((key) => localStorage.setItem(key, '1')),
  /** A real account in this browser gets its own first visit. */
  forget() {
    ;[KEY, ...QUIET].forEach((key) => localStorage.removeItem(key))
    where = START
  },
}
const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}
export const useGuide = () => useSyncExternalStore(subscribe, guide.get)
