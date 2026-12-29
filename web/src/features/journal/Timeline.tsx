/**
 * The timeline in Around the Courtyard: scenes and echoes together, month by month. A branch with
 * a leaf for each month of the year stays at the top; a leaf is larger when more was kept in its
 * month, and touching it goes there. Older months follow by themselves as the page goes down.
 */
import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { api, type ApiError, type Person } from '../../api'
import { useMe } from '../../auth'
import { getLang, useT } from '../../i18n'
import { useHint, useSync } from '../../live'
import { I } from '../../ui/icons'
import { useCalled } from '../../ui/people'
import { useTextSize } from '../../ui/screen'
import { useTitle, type Memory } from '../memories/memory'
import { playChain, time, usePlayer } from '../memories/voice'
import { useWhen, type Player } from './Feed'
import './timeline.css'

type Kept = { month: string; scenes: number; echoes: number }
type Echo = Pick<Memory, 'id' | 'kind' | 'title' | 'question' | 'words' | 'lang' | 'audio' | 'len'>
type Item = { id: string; at: string; by: Person; mine: boolean } & (
  | { kind: 'moment'; moment: { id: string; caption: string | null; lang: string; image_url: string; voice: boolean } }
  | { kind: 'memory'; memory: Echo }
)
type Only = '' | 'scenes' | 'echoes'
const KIND = { scenes: 'moment', echoes: 'memory' } as const

const locale = () => `${getLang() === 'od' ? 'or' : getLang()}-IN`
/** A month's name; its first day at noon is in that month wherever one lives. */
const named = (month: string, how: Intl.DateTimeFormatOptions) =>
  new Date(`${month}-01T12:00:00Z`).toLocaleDateString(locale(), { ...how, timeZone: 'UTC' })
const many = (only: Only, kept: Kept) => (only ? kept[only] : kept.scenes + kept.echoes)

/** GET, and again when something is shared or taken away here. */
function useKept<T>(group: string, path: string) {
  const [state, setState] = useState<{ path: string; data?: T; problem?: ApiError }>({ path })
  const latest = useRef(path)
  latest.current = path
  const load = useCallback(
    () => api<T>('GET', path).then(
      (data) => { if (latest.current === path) setState({ path, data }) },
      // What is already on screen stays there.
      (problem: ApiError) => { if (latest.current === path) setState((had) => ({ ...(had.path === path ? had : { path }), problem })) },
    ),
    [path],
  )
  useEffect(() => void load(), [load])
  useHint((hint) => {
    if (hint.type === 'plant' && hint.group_id === group) void load()
  })
  return state.path === path ? state : { path }
}

function useCount() {
  const t = useT()
  return (kept: Kept, only: Only) =>
    (['scenes', 'echoes'] as const)
      .filter((what) => kept[what] && (!only || only === what))
      .map((what) => (kept[what] === 1 ? t(`journal.${what}_one`) : t(`journal.${what}`, { n: kept[what] })))
      .join(' · ')
}

export function Timeline({ group }: { group: string }) {
  const t = useT()
  const [search, setSearch] = useSearchParams()
  const { data: all, problem } = useKept<Kept[]>(group, `/groups/${group}/timeline`)
  const only = (['scenes', 'echoes'].includes(search.get('only') ?? '') ? search.get('only') : '') as Only
  const months = all?.filter((kept) => many(only, kept))
  const asked = search.get('month')
  // The month on top: the one chosen, or the nearest older one that has something.
  const first = Math.max(0, months?.findIndex((kept) => !asked || kept.month <= asked) ?? 0)
  const start = months?.[first]?.month
  const of = `${group} ${only} ${start}`
  const [shown, setShown] = useState({ of, n: 1 })
  const n = shown.of === of ? shown.n : 1
  const [here, setHere] = useState<string>()
  const box = useRef<HTMLDivElement>(null)
  const player = usePlayer()

  const set = (changes: Record<string, string>) => {
    const next = new URLSearchParams(search)
    next.delete('at')
    Object.entries(changes).forEach(([key, value]) => (value ? next.set(key, value) : next.delete(key)))
    setSearch(next, { replace: true })
  }
  const go = (month: string) => {
    set({ month })
    setShown({ of: '', n: 1 })
    setHere(month)
    // The page goes back to where the branch is at the top, so the month begins right under it.
    const page = box.current?.closest('.scr')
    if (page) page.scrollTop = Math.min(page.scrollTop, box.current!.offsetTop)
  }

  // Which month is being read: the last one whose name has gone under the branch.
  useEffect(() => {
    const page = box.current?.closest('.scr')
    if (!page) return
    const look = () => {
      const edge = page.getBoundingClientRect().top + 130
      const passed = [...box.current!.querySelectorAll<HTMLElement>('[data-month]')].filter((one) => one.getBoundingClientRect().top < edge)
      setHere(passed.at(-1)?.dataset.month)
    }
    page.addEventListener('scroll', look, { passive: true })
    return () => page.removeEventListener('scroll', look)
  }, [all !== undefined])

  if (!all) return problem ? <p role="alert">{t(problem.messageKey)}</p> : <div className="skel" style={{ minHeight: 300 }} aria-busy="true" />
  if (!all.length) return <div className="cd empty tl-none"><I.leaf /><h3>{t('journal.timeline_empty')}</h3><p>{t('journal.timeline_empty_text')}</p></div>
  const now = months!.some((kept) => kept.month === here) ? here! : (start ?? all[0].month)
  return (
    <div className="tl-all" ref={box} data-testid="timeline">
      <Branch all={all} only={only} now={now} go={go} />
      <div className="tl-only" role="group" aria-label={t('journal.filter')}>
        {(['scenes', 'echoes'] as const).map((what) => (
          <button key={what} type="button" className={`chip ${only === what ? 'on' : ''}`} aria-pressed={only === what} data-testid={`timeline.${what}`}
            onClick={() => set({ only: only === what ? '' : what })}>
            {what === 'scenes' ? <I.pic /> : <I.mic />}{t(what === 'scenes' ? 'journal.kind.moments' : 'journal.kind.memories')}
          </button>
        ))}
      </div>
      {!months!.length && <p style={{ padding: '24px 0' }}>{t('journal.timeline_empty')}</p>}
      {months!.slice(first, first + n).map((kept, i, list) => (
        <Month key={kept.month} group={group} kept={kept} only={only} player={player}
          next={i === list.length - 1 && first + n < months!.length ? () => setShown({ of, n: n + 1 }) : undefined} />
      ))}
    </div>
  )
}

/** The year as a branch. Months with nothing are small buds. */
function Branch({ all, only, now, go }: { all: Kept[]; only: Only; now: string; go: (month: string) => void }) {
  const t = useT()
  const count = useCount()
  const year = now.slice(0, 4)
  const years = [...new Set(all.map((kept) => kept.month.slice(0, 4)))] // newest first
  const at = years.indexOf(year)
  const most = Math.max(1, ...all.map((kept) => many(only, kept)))
  // Twelve have to fit on a phone, so longer or larger names become one letter.
  const larger = useTextSize() > 1
  const short = getLang() === 'en' && !larger && innerWidth >= 360 ? 'short' : 'narrow'
  const turn = (to: string | undefined, label: string, Icon: typeof I.go) => (
    <button type="button" className="tl-turn" disabled={!to} aria-label={t(label)} onClick={() => go(all.find((kept) => kept.month.startsWith(to!))!.month)}><Icon /></button>
  )
  return (
    <div className="tl-branch" data-testid="timeline.branch">
      <div className="tl-year">
        {years.length > 1 && turn(years[at + 1], 'journal.year_before', I.back)}
        <b aria-live="polite">{year}</b>
        {years.length > 1 && turn(years[at - 1], 'journal.year_after', I.go)}
      </div>
      <div className="tl-months" role="group" aria-label={t('journal.months')}>
        {Array.from({ length: 12 }, (_, i) => {
          const month = `${year}-${String(i + 1).padStart(2, '0')}`
          const kept = all.find((one) => one.month === month)
          const n = kept ? many(only, kept) : 0
          return (
            <button key={month} type="button" disabled={!n} aria-current={month === now || undefined} data-testid={`timeline.${month}`}
              aria-label={`${named(month, { month: 'long', year: 'numeric' })}${n ? `, ${count(kept!, only)}` : ''}`} onClick={() => go(month)}>
              <svg viewBox="0 0 30 34" preserveAspectRatio="xMidYMax" aria-hidden="true" style={{ '--size': 0.55 + 0.45 * Math.sqrt(n / most), '--turn': `${i % 2 ? 30 : 18}deg` } as CSSProperties}>
                {n ? (
                  <g className="leaf"><path d="M15 30C6 25 5 13 15 3c10 10 9 22 0 27z" /><path className="vein" d="M15 30V12" /></g>
                ) : <circle cx="15" cy="30" r="2.2" />}
              </svg>
              <span>{named(month, { month: short })}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

function Month({ group, kept, only, player, next }: { group: string; kept: Kept; only: Only; player: Player; next?: () => void }) {
  const t = useT()
  const count = useCount()
  const when = useWhen()
  const { data, problem } = useKept<Item[]>(group, `/groups/${group}/timeline/${kept.month}`)
  const [search] = useSearchParams()
  const end = useRef<HTMLDivElement>(null)
  const more = useRef(next)
  more.current = next
  const last = !!next && !!data
  // The next month is asked for a little before the end of this one is seen.
  useEffect(() => {
    if (!last) return
    const watch = new IntersectionObserver((seen) => seen.some((one) => one.isIntersecting) && more.current?.(), {
      root: end.current!.closest('.scr'), rootMargin: '0px 0px 600px 0px',
    })
    watch.observe(end.current!)
    return () => watch.disconnect()
  }, [last])
  // Back from a scene or an echo: to the place it was opened from, once.
  const back = search.get('at')
  const ready = !!data
  useEffect(() => {
    if (!ready || !back) return
    const one = document.getElementById(`tl-${back}`)
    one?.scrollIntoView({ block: 'center' })
    one?.focus({ preventScroll: true })
  }, [ready]) // eslint-disable-line react-hooks/exhaustive-deps

  const days: { key: string; items: Item[] }[] = []
  for (const item of data ?? []) {
    if (only && item.kind !== KIND[only]) continue
    const key = when.key(item.at)
    if (days.at(-1)?.key === key) days.at(-1)!.items.push(item)
    else days.push({ key, items: [item] })
  }
  return (
    <section data-month={kept.month} data-testid="timeline.month" aria-labelledby={`month-${kept.month}`}>
      <div className="tl-name">
        <h3 id={`month-${kept.month}`}>{named(kept.month, { month: 'long', year: 'numeric' })}</h3>
        <span>{count(kept, only)}</span>
      </div>
      {problem && <p role="alert">{t(problem.messageKey)}</p>}
      {!data && !problem && <div className="skel" style={{ minHeight: 420 }} aria-busy="true" />}
      <ol className="tl-days">
        {days.map((day) => <Day key={day.key} day={day} group={group} month={kept.month} player={player} />)}
      </ol>
      <div ref={end} />
    </section>
  )
}

function Day({ day, group, month, player }: { day: { key: string; items: Item[] }; group: string; month: string; player: Player }) {
  const t = useT()
  const navigate = useNavigate()
  const called = useCalled(group)
  const title = useTitle()
  const { tz } = useMe()
  const when = useWhen()
  const today = useSync()?.world.now
  const { pathname, search } = useLocation()
  const open = (id: string, to: string) => {
    const place = new URLSearchParams(search)
    place.set('month', month)
    place.set('at', id)
    const from = `${pathname}?${place}`
    navigate(from, { replace: true }) // the browser's own Back comes here too
    navigate(to, { state: { from } })
  }
  const part = (how: Intl.DateTimeFormatOptions) => new Date(day.items[0].at).toLocaleDateString(locale(), { ...how, timeZone: tz })
  const scenes = day.items.filter((item) => item.kind === 'moment')
  const echoes = day.items.filter((item) => item.kind === 'memory')
  const who = (item: Item) => (item.mine ? t('ui.common.you') : called(item.by))
  const lone = scenes.length === 1 ? scenes[0] : undefined
  return (
    <li className={today && when.key(today) === day.key ? 'today' : ''}>
      <time dateTime={day.key} aria-label={part({ weekday: 'long', day: 'numeric', month: 'long' })}>
        <b>{part({ day: 'numeric' })}</b>
        <span>{part({ weekday: 'short' })}</span>
      </time>
      <div className="tl-in">
        {scenes.length > 0 && (
          <div className={`tl-photos n${scenes.length === 4 ? 2 : Math.min(scenes.length, 3)}`}>
            {scenes.map((item) => (
              <button key={item.id} id={`tl-${item.id}`} type="button" data-testid="timeline.scene" onClick={() => open(item.id, `/moments/g/${group}?at=${item.moment.id}`)}
                aria-label={[t('journal.open_photo', { name: item.by.name }), item.moment.caption].filter(Boolean).join('. ')}>
                <img src={item.moment.image_url} alt="" loading="lazy" onError={(e) => (e.currentTarget.hidden = true)} />
                {item.moment.voice && <I.mic />}
              </button>
            ))}
          </div>
        )}
        {lone && <p className="tl-cap"><b>{who(lone)}</b>{lone.moment.caption && <span dir="auto" lang={lone.moment.lang}> {lone.moment.caption}</span>}</p>}
        {echoes.map((item) => {
          const { memory } = item
          // A title made of the first words would only say them twice.
          const own = memory.words.startsWith(memory.title.replace(/…$/, ''))
          const heading = memory.words && own ? memory.question : title(memory as Memory)
          const playing = player.playing === memory.id
          return (
            <div key={item.id} className="tl-echo" data-testid="timeline.echo">
              <button type="button" id={`tl-${item.id}`} onClick={() => open(item.id, `/memories/${memory.id}`)}>
                <span className="tl-who">{who(item)}</span>
                {heading && <b dir="auto" lang={memory.title && !own ? memory.lang : undefined}>{heading}</b>}
                {memory.words && <span className={`tl-words ${heading ? '' : 'alone'}`} dir="auto" lang={memory.lang}>{memory.words}</span>}
              </button>
              {memory.audio && (
                <button type="button" className="tl-play" aria-pressed={playing} aria-label={`${t(playing ? 'memories.stop' : 'memories.play')}, ${time(Math.max(1, memory.len))}`}
                  onClick={() => playing ? player.stop() : player.play(memory.id, (done) => playChain([`/api/memories/${memory.id}/audio`], done))}>
                  {playing ? <I.x /> : <I.play />}<span>{time(Math.max(1, memory.len))}</span>
                </button>
              )}
            </div>
          )
        })}
      </div>
    </li>
  )
}
