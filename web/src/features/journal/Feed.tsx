/**
 * Around the Courtyard, as a list: photographs, stories, and quieter lines for what people
 * did. Nothing here is a copy; each opens the thing it is about. The same pieces make the
 * short preview in a courtyard and the recent photos in Moments.
 */
import { useState, type CSSProperties, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { api, type ApiError, type Person } from '../../api'
import { useMe } from '../../auth'
import { getLang, useT } from '../../i18n'
import { useLanguages } from '../../i18n/server'
import { useSync } from '../../live'
import { useTulsis } from '../../tulsi'
import { toast } from '../../ui'
import { I } from '../../ui/icons'
import { useCalled } from '../../ui/people'
import { Av, NoteBar } from '../../ui/screen'
import { Words } from '../../ui/Words'
import { Replies } from '../moments/Replies'
import type { Moment, Reaction } from '../moments/types'
import { useTitle, type Memory } from '../memories/memory'
import { playChain, time, usePlayer } from '../memories/voice'
import './journal.css'

export type Line = 'game' | 'topic' | 'quest' | 'quest_told' | 'call' | 'stage' | 'bloom' | 'elder_note' | 'plant'
export type Entry = { id: string; at: string; by: Person | null; mine: boolean } & (
  | { kind: 'moment'; moment: Moment }
  | { kind: 'memory'; memory: Memory & { replies: number } }
  | { kind: 'message'; message: { id: string; text: string; lang: string } }
  | { kind: Line; game?: { id: string; answer: string | null; right: string[] }; topic?: { id: string; title: string; lang: string } }
)
export type Player = ReturnType<typeof usePlayer>
const DAY = 24 * 60 * 60 * 1000
const OPEN_DAYS = 2 // days shown in full; the older ones are folded

/** "Today", "Yesterday" or the date, and the time, by the app's own clock and theirs. */
export function useWhen() {
  const t = useT()
  const { tz } = useMe()
  const now = useSync()?.world.now
  const locale = `${getLang() === 'od' ? 'or' : getLang()}-IN`
  const key = (at: string | number) => new Date(at).toLocaleDateString('en-CA', { timeZone: tz })
  return {
    key,
    day: (at: string) => {
      const today = new Date(now ?? Date.now()).getTime()
      if (key(at) === key(today)) return t('courtyard.today')
      if (key(at) === key(today - DAY)) return t('courtyard.yesterday')
      return new Date(at).toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long', timeZone: tz })
    },
    clock: (at: string) => new Date(at).toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit', timeZone: tz }),
  }
}

function Head({ by, mine, what, children }: { by: Person; mine: boolean; what: string; children: ReactNode }) {
  const called = useCalled()
  const t = useT()
  return (
    <div className="jr-head">
      <Av id={by.id} name={by.name} size={38} />
      <span className="g">
        <span className="jr-what">{t(mine ? `journal.${what}_mine` : `journal.${what}`, { name: called(by) })}</span>
        <span className="jr-meta">{children}</span>
      </span>
    </div>
  )
}

/** A photograph with its words, hearts and replies. `group`: the courtyard it is seen in. */
export function MomentEntry({ moment, group, name, meta, changed }: { moment: Moment; group: string; name: string; meta: ReactNode; changed: () => unknown }) {
  const t = useT()
  const navigate = useNavigate()
  const [talking, setTalking] = useState(false)
  const react = (kind: Reaction) =>
    api(moment.my[kind] ? 'DELETE' : 'PUT', `/moments/${moment.id}/react/${kind}`).then(changed, (problem: ApiError) => toast(t(problem.messageKey)))
  const from = location.pathname + location.search
  return (
    <article className="jr" data-testid="journal.moment">
      <Head by={moment.from} mine={moment.mine} what="moment">{meta}</Head>
      <button type="button" className="jr-photo" aria-label={t('journal.open_photo', { name: moment.from.name })}
        onClick={() => navigate(`/moments/g/${group}?at=${moment.id}`, { state: { from } })}>
        <img src={moment.image_url} alt="" loading="lazy" onError={(e) => (e.currentTarget.hidden = true)} />
        {moment.new && <span className="jr-new">{t('moments.new_mark')}</span>}
        {moment.voice_url && <span className="jr-voice"><I.mic /></span>}
      </button>
      {moment.caption && <Words kind="moment" id={moment.id} text={moment.caption} lang={moment.lang} listen={false} style={{ marginTop: 10, color: 'var(--ink)' }} />}
      <div className="jr-do">
        {(['love', 'laugh'] as const).map((kind) => {
          const Icon = kind === 'love' ? I.heart : I.laugh
          return (
            <button key={kind} type="button" className={moment.my[kind] ? 'on' : ''} aria-pressed={moment.my[kind]} aria-label={t(`journal.${kind}`, { n: moment.counts[kind] })} onClick={() => void react(kind)}>
              <Icon />{moment.counts[kind] > 0 && <span>{moment.counts[kind]}</span>}
            </button>
          )
        })}
        <button type="button" data-testid="journal.reply" onClick={() => setTalking(true)}>
          <I.chat /><span>{moment.replies ? t(moment.replies === 1 ? 'journal.reply_one' : 'journal.replies', { n: moment.replies }) : t('journal.reply')}</span>
        </button>
      </div>
      {talking && <Replies moment={moment.id} g={group} group={name} onClose={() => { setTalking(false); void changed() }} />}
    </article>
  )
}

function MemoryEntry({ entry, player, clock }: { entry: Entry & { kind: 'memory' }; player: Player; clock: string }) {
  const t = useT()
  const navigate = useNavigate()
  const title = useTitle()
  const languages = useLanguages()
  const { memory } = entry
  const open = () => navigate(`/memories/${memory.id}`, { state: { from: location.pathname + location.search } })
  const language = languages?.find((one) => one.code === memory.lang)?.native_name
  return (
    <article className="jr" data-testid="journal.memory">
      <Head by={entry.by!} mine={entry.mine} what={memory.kind === 'voice' ? 'voice' : 'memory'}>
        {clock}{language && <> · <span lang={memory.lang}>{language}</span></>}
      </Head>
      <button type="button" className="jr-story" lang={memory.lang} dir="auto" onClick={open}>
        <span className="jr-title">{title(memory)}</span>
        {memory.words && <span className="jr-words">{memory.words}</span>}
      </button>
      {memory.audio && (
        <NoteBar len={time(Math.max(1, memory.len))} playing={player.playing === memory.id} label={t(player.playing === memory.id ? 'memories.stop' : 'memories.play')}
          onToggle={() => player.playing === memory.id ? player.stop() : player.play(memory.id, (done) => playChain([`/api/memories/${memory.id}/audio`], done))} />
      )}
      <div className="jr-do">
        <button type="button" onClick={open}><I.book /><span>{t(memory.audio ? 'journal.transcript' : 'journal.read')}</span></button>
        <button type="button" onClick={open}><I.chat /><span>{memory.replies ? t(memory.replies === 1 ? 'journal.reply_one' : 'journal.replies', { n: memory.replies }) : t('journal.reply')}</span></button>
      </div>
    </article>
  )
}

const ICON: Record<Line, (typeof I)[keyof typeof I]> = {
  game: I.pic, topic: I.chat, quest: I.chk, quest_told: I.chk, call: I.vid, stage: I.pot, bloom: I.leaf, elder_note: I.call, plant: I.leaf,
}

export function LineEntry({ entry, group, clock }: { entry: Entry & { kind: Line }; group: string; clock: string }) {
  const t = useT()
  const navigate = useNavigate()
  const called = useCalled()
  const species = useTulsis().data?.find((plant) => plant.group_id === group)?.species ?? 'tulsi'
  const { kind, game, topic } = entry
  const Icon = ICON[kind]
  const plant = t(`plant.${species}.name`)
  const words = kind === 'bloom' ? t(`journal.bloom_${species}`) : t(`journal.${kind}${entry.mine ? '_mine' : ''}`, { name: entry.by ? called(entry.by) : '', plant })
  const right = game?.right ?? []
  const more = game?.answer
    ? `${game.answer}. ${right.length ? t('journal.guessed', { names: new Intl.ListFormat(getLang() === 'od' ? 'or' : getLang()).format(right) }) : ''}`
    : topic?.title
  const to = {
    game: undefined, topic: topic && `/topics/${topic.id}`, plant: `/g/${group}/plant`, stage: `/g/${group}/plant`,
    bloom: `/g/${group}/plant`, elder_note: `/g/${group}/ajji`, quest: undefined, quest_told: undefined, call: undefined,
  }[kind]
  const grown = kind === 'stage' || kind === 'bloom' || kind === 'plant'
  const body = (
    <>
      <span className={`jr-dot ${grown ? 'grown' : ''}`}><Icon /></span>
      <span className="g">
        <span className="jr-what">{words}</span>
        {more && <span className="jr-more" dir="auto" lang={topic?.lang}>{more}</span>}
        <span className="jr-meta">{clock}</span>
      </span>
      {to && <span className="go"><I.go /></span>}
    </>
  )
  return to ? <button type="button" className="jr jr-line" onClick={() => navigate(to)}>{body}</button> : <div className="jr jr-line">{body}</div>
}

/** One line through time: each day named once, and what happened on it, newest first. After
 *  the first `open` days a day is only its name, until it is tapped. */
export function Days({ items, open = Infinity, children }: { items: Entry[]; open?: number; children: (entry: Entry, clock: string) => ReactNode }) {
  const when = useWhen()
  const days: { key: string; first: number; items: Entry[] }[] = []
  items.forEach((entry, i) => {
    const key = when.key(entry.at)
    if (days.at(-1)?.key === key) days.at(-1)!.items.push(entry)
    else days.push({ key, first: i, items: [entry] })
  })
  return (
    <div className="jr-time">
      {days.map((day, n) => {
        const head = <h3 className="jr-day" id={`day-${day.key}`} data-testid="journal.day">{when.day(day.items[0].at)}</h3>
        const list = (
          <ol>
            {day.items.map((entry, i) => (
              <li key={entry.id} className="in" style={{ '--d': Math.min(day.first + i, 6) } as CSSProperties}>
                {children(entry, when.clock(entry.at))}
              </li>
            ))}
          </ol>
        )
        return (
          <section key={day.key} aria-labelledby={`day-${day.key}`}>
            {n < open ? <>{head}{list}</> : (
              <details className="more jr-older" data-testid="journal.older">
                <summary>{head}<span className="mu sm">{day.items.length}</span></summary>
                {list}
              </details>
            )}
          </section>
        )
      })}
    </div>
  )
}

/** The entries in full, under their days. */
export function Feed({ items, group, name, changed }: { items: Entry[]; group: string; name: string; changed: () => unknown }) {
  const player = usePlayer()
  return (
    <Days items={items} open={OPEN_DAYS}>
      {(entry, clock) =>
        entry.kind === 'message' ? null : entry.kind === 'moment' ? (
          <MomentEntry moment={entry.moment} group={group} name={name} meta={clock} changed={changed} />
        ) : entry.kind === 'memory' ? (
          <MemoryEntry entry={entry} player={player} clock={clock} />
        ) : (
          <LineEntry entry={entry} group={group} clock={clock} />
        )}
    </Days>
  )
}

export type Page = { items: Entry[]; more: boolean }
