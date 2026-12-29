/** Everything a family keeps: stories, answers to them, weekly wraps. One story to hear now,
 *  one button to record, then one kind at a time. */
import { useState, type ReactNode } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import type { Group } from '../../api'
import { useMe } from '../../auth'
import { useT } from '../../i18n'
import { useLoad, useSync } from '../../live'
import { Button, Sheet } from '../../ui'
import { I } from '../../ui/icons'
import { useCalled } from '../../ui/people'
import { Av, Scr, Strip, Tabs, Top, Wait } from '../../ui/screen'
import { useWordAudio } from '../../ui/Words'
import { WrapList } from '../wrapped/Wraps'
import { DAY_MS, useDay, useTitle, type Memory } from './memory'
import { playChain, takeUrls, time, usePlayer, type Notes } from './voice'
import { Privacy } from './Who'
import './memories.css'

const KINDS = ['all', 'voice', 'written', 'replies', 'wraps'] as const
type Kind = (typeof KINDS)[number]
const NOTHING = { g: '', who: '', words: '', old: '' }

/** The newest story while it is young, else another one each day. */
function useStoryOfTheDay(stories?: Memory[]) {
  const now = new Date(useSync()?.world.now ?? Date.now()).getTime()
  const told = stories?.filter((one) => one.state === 'ready') ?? []
  if (told.length < 3) return undefined
  return now - new Date(told[0]!.at).getTime() < 3 * DAY_MS ? told[0] : told[Math.floor(now / DAY_MS) % told.length]
}

export function Memories() {
  const t = useT()
  const navigate = useNavigate()
  const [search, setSearch] = useSearchParams()
  const [finding, setFinding] = useState(false)
  const { data: groups } = useLoad<Group[]>('/groups')
  const load = useLoad<Memory[]>('/memories', ['plant'])
  const { data: stories } = load
  const kind = (KINDS as readonly string[]).includes(search.get('kind') ?? '') ? (search.get('kind') as Kind) : 'all'
  const [g, who, words, old] = ['g', 'who', 'words', 'old'].map((key) => search.get(key) ?? '')
  // Kept in the address, so that coming back from a story finds the same place.
  const set = (changes: Record<string, string>) => {
    const next = new URLSearchParams(search)
    Object.entries(changes).forEach(([key, value]) => (value ? next.set(key, value) : next.delete(key)))
    setSearch(next, { replace: true })
  }
  const told = kind === 'all' || kind === 'voice' || kind === 'written'
  const narrowed = !!(g || who || words || old)
  const today = useStoryOfTheDay(stories)
  const first = kind === 'all' && !narrowed ? today : undefined
  const groupName = (memory: Memory) => groups?.find((group) => group.id === memory.group_id)?.name

  return (
    <Scr top={0} pad="var(--sb) 20px 120px" style={{ '--col': '860px' } as React.CSSProperties}>
      <Top title={t('memories.title')}>
        <button type="button" className="rd" aria-label={t('memories.find')} data-testid="memories.find" onClick={() => setFinding(true)}><I.find /></button>
      </Top>
      {!stories && kind === 'all' && !narrowed && !load.failed && <div className="mem-first wait" aria-hidden="true" />}
      {first && <First key={first.id} memory={first} group={groupName(first)} />}
      {/* Not above the weekly wraps: there it would be a second main button. */}
      {kind !== 'wraps' && <Button data-testid="memories.new" onClick={() => navigate(`/memories/new${g ? `?g=${g}` : ''}`)}><I.mic />{t('courtyard.tour_memory')}</Button>}
      <Tabs value={kind} label={t('memories.kinds')} onPick={(key) => set({ kind: key === 'all' ? '' : key })}
        options={KINDS.map((key) => ({ key, label: t(`memories.${key === 'wraps' ? 'tab' : 'kind'}.${key}`), testid: `memories.kind-${key}` }))} />
      {narrowed && (
        <button type="button" className="chip" style={{ marginBottom: 12 }} onClick={() => set(NOTHING)}>
          {t('memories.show_all')}<I.x />
        </button>
      )}
      {told && (stories
        ? <Stories all={stories} but={first?.id} groupName={groupName} pick={{ kind, g, who, words, old }} />
        : <Wait load={load} heights={[132, 132, 132]} />)}
      {told && kind !== 'written' && !narrowed && <VoiceNotes />}
      {kind === 'replies' && <Replies pick={{ g, who, words, old }} />}
      {kind === 'wraps' && <WrapList g={g} />}
      {finding && (
        <Find groups={groups} stories={stories} now={{ g, who, words, old }} onClose={() => setFinding(false)}
          onFind={(changes) => { set(changes); setFinding(false) }} />
      )}
    </Scr>
  )
}

type Pick = { g: string; who: string; words: string; old: string }
const has = (memory: Memory, { g, who, words }: Pick) =>
  (!g || memory.group_id === g) &&
  (!who || memory.author.id === who) &&
  (!words || [memory.title, memory.words, memory.question].join(' ').toLocaleLowerCase().includes(words.toLocaleLowerCase()))
const order = (list: Memory[], old: string) => (old ? [...list].reverse() : list)

/** By courtyard, person, words and date. Only what this person may already see is listed. */
function Find({ groups, stories, now, onFind, onClose }: { groups?: Group[]; stories?: Memory[]; now: Pick; onFind: (pick: Pick) => void; onClose: () => void }) {
  const t = useT()
  const called = useCalled()
  const [pick, setPick] = useState(now)
  const people = [...new Map(stories?.filter((m) => !m.mine && (!pick.g || m.group_id === pick.g)).map((m) => [m.author.id, m.author])).values()]
  const row = (title: string, options: { id: string; name: string; face?: ReactNode }[], key: 'g' | 'who' | 'old') => (
    <fieldset className="mem-find">
      <legend>{title}</legend>
      <Strip>
        {options.map((one) => (
          <button key={one.id} type="button" className="chip" aria-pressed={pick[key] === one.id} onClick={() => setPick({ ...pick, [key]: one.id })}>{one.face}{one.name}</button>
        ))}
      </Strip>
    </fieldset>
  )
  return (
    <Sheet title={t('memories.find')} onClose={onClose}
      foot={<Button type="submit" form="memories-find" data-testid="memories.go">{t('memories.find_go')}</Button>}
      more={(Object.values(now).some(Boolean) || Object.values(pick).some(Boolean)) && <Button variant="quiet" onClick={() => onFind(NOTHING)}>{t('memories.show_all')}</Button>}>
      <form id="memories-find" className="stack" onSubmit={(event) => { event.preventDefault(); onFind({ ...pick, words: pick.words.trim() }) }}>
        <input type="text" value={pick.words} maxLength={60} enterKeyHint="search" aria-label={t('memories.find_words')} placeholder={t('memories.find_words')} data-testid="memories.words" onChange={(event) => setPick({ ...pick, words: event.target.value })} />
        {people.length > 0 && row(t('memories.by_person'), [{ id: '', name: t('memories.anyone') }, ...people.map((p) => ({ id: p.id, name: called(p), face: <Av id={p.id} name={p.name} size={28} /> }))], 'who')}
        {groups && groups.length > 1 && row(t('memories.filter'), [{ id: '', name: t('memories.any_group') }, ...groups], 'g')}
        {row(t('memories.by_date'), [{ id: '', name: t('memories.newest') }, { id: '1', name: t('memories.oldest') }], 'old')}
      </form>
    </Sheet>
  )
}

const Empty = ({ icon, title, text }: { icon: ReactNode; title: string; text: string }) => (
  <div className="empty mem-empty">{icon}<h3>{title}</h3><p style={{ marginTop: 4 }}>{text}</p></div>
)

/** Who told it, and when, in one line. */
function By({ memory, size = 28 }: { memory: Memory; size?: number }) {
  const t = useT()
  const called = useCalled()
  const day = useDay()
  return (
    <span className="mem-by">
      <Av id={memory.author.id} name={memory.author.name} size={size} />
      <span className="g">{memory.mine ? t('ui.common.you') : called(memory.author)} · {day(memory.at)}</span>
      {memory.audio && <span className="mem-len"><I.play />{time(memory.len)}</span>}
    </span>
  )
}

/** One story to hear now: the card opens it, the round button plays it here. */
function First({ memory, group }: { memory: Memory; group?: string }) {
  const t = useT()
  const navigate = useNavigate()
  const title = useTitle()
  const { playing, play, stop } = usePlayer()
  const read = useWordAudio('memory', memory.id)
  const on = !!playing || read.playing
  const toggle = () => {
    if (!memory.audio) return read.play(memory.words, memory.lang)
    if (playing) stop()
    else play('first', (done) => playChain([`/api/memories/${memory.id}/audio`], done))
  }
  return (
    <div className="mem-first">
      <button type="button" className="mem-open" data-testid="memories.card" onClick={() => navigate(`/memories/${memory.id}`)}>
        <span className="mem-top"><By memory={memory} size={56} /></span>
        <span className="lead" role="heading" aria-level={2} dir="auto" lang={memory.title ? memory.lang : undefined}>{title(memory)}</span>
        {memory.words && <span className="mem-peek three" dir="auto" lang={memory.lang}>{memory.words}</span>}
        <Privacy memory={memory} group={group} />
      </button>
      {(memory.audio || memory.words) && (
        <button type="button" className="mem-play" aria-label={t(on ? 'ui.words.stop' : 'ui.words.listen')} aria-pressed={on} data-testid="memories.first-play" onClick={toggle}>
          {on ? <I.square /> : memory.audio ? <I.play /> : <I.snd />}
        </button>
      )}
    </div>
  )
}

function Stories({ all, but, groupName, pick }: { all: Memory[]; but?: string; groupName: (memory: Memory) => string | undefined; pick: Pick & { kind: Kind } }) {
  const t = useT()
  const shown = order(all.filter((m) => m.id !== but && has(m, pick) && (pick.kind === 'all' || (pick.kind === 'voice') === (m.kind === 'voice'))), pick.old)
  if (!shown.length) return <Empty icon={<I.book />} title={t(all.length ? 'memories.no_match' : 'memories.none')} text={t(all.length ? 'memories.no_match_text' : 'memories.none_text')} />
  return (
    <div className="cols">
      {shown.map((memory) => <Card key={memory.id} memory={memory} group={groupName(memory)} />)}
    </div>
  )
}

function Replies({ pick }: { pick: Pick }) {
  const t = useT()
  const navigate = useNavigate()
  const called = useCalled()
  const load = useLoad<Memory[]>('/memories?replies=true', ['plant'])
  if (!load.data) return <Wait load={load} />
  const shown = order(load.data.filter((m) => m.to_story && has(m, pick)), pick.old)
  if (!shown.length) return <Empty icon={<I.chat />} title={t('memories.no_replies')} text={t('memories.no_replies_text')} />
  return (
    <div className="cols">
      {shown.map((m) => (
        <button key={m.id} type="button" className="cd" onClick={() => navigate(`/memories/${m.to_story!.id}`)}>
          <span className="rw">
            <Av id={m.author.id} name={m.author.name} />
            <span className="g">
              <b className="mem-name">{m.mine ? t('ui.common.you') : called(m.author)}</b>
              <span className="mu sm">{t('memories.reply_to', { title: m.to_story!.title })}</span>
            </span>
          </span>
          {m.words && <span className="mem-peek" dir="auto" lang={m.lang}>{m.words}</span>}
        </button>
      ))}
    </div>
  )
}

function Card({ memory, group }: { memory: Memory; group?: string }) {
  const t = useT()
  const navigate = useNavigate()
  const title = useTitle()
  return (
    <button type="button" className="cd mem-card" data-testid="memories.card" onClick={() => navigate(`/memories/${memory.id}`)}>
      <span className="mem-name" role="heading" aria-level={3} dir="auto" lang={memory.title ? memory.lang : undefined}>{title(memory)}</span>
      <By memory={memory} />
      {memory.words && <span className="mem-peek" dir="auto" lang={memory.lang}>{memory.words}</span>}
      {memory.state === 'working' && <span className="mem-peek">{t('memories.writing')}</span>}
      <Privacy memory={memory} group={group} />
    </button>
  )
}

/** Private recordings sent from one person to another, from before memories. */
function VoiceNotes() {
  const t = useT()
  const me = useMe()
  const navigate = useNavigate()
  const { data: notes } = useLoad<Notes>('/voice', ['inbox'])
  const called = useCalled()
  const { playing, play, stop } = usePlayer()
  return (
    <>
      <div className="sec" style={{ marginBottom: 4 }}><h2>{t('ui.memories.notes')}</h2></div>
      <p className="sm" style={{ marginBottom: 12 }}>{t('memories.notes_text')}</p>
      {!!notes && notes.mine.length + notes.received.length > 0 && (
        <div className="list mem-notes">
          {notes.mine.map((note) => (
            <button
              key={note.id}
              type="button"
              className="li"
              aria-pressed={playing === note.id}
              // A note of yours has at most three takes; the first missing one ends it.
              onClick={() => (playing === note.id ? stop() : play(note.id, (done) => playChain(takeUrls(note.id, 3), done)))}
            >
              <Av id={me.id} name={t('ui.common.you')} />
              <span className="g">
                <b>{note.title}</b>
                <span className="mu sm">{t('ui.memories.mine', { time: time(note.len), names: note.to.join(', ') })}</span>
              </span>
              <span className="tl round">{playing === note.id ? <I.square /> : <I.play />}</span>
            </button>
          ))}
          {notes.received.map((note) => (
            <button key={note.id} type="button" className="li" onClick={() => navigate(`/memories/note/${note.id}`)}>
              <Av id={note.from.id} name={note.from.name} />
              <span className="g">
                <b>{note.title}</b>
                <span className="mu sm">{t('ui.memories.theirs', { name: called(note.from), time: time(note.len) })}</span>
              </span>
              <span className="tl round"><I.play /></span>
            </button>
          ))}
        </div>
      )}
      <Button variant="ghost" style={{ marginTop: 16 }} onClick={() => navigate('/memories/tell')}>
        <I.mic />{t('memories.send_note')}
      </Button>
    </>
  )
}
