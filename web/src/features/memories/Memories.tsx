/** Everything a family keeps: stories, answers to them, weekly wraps and old photos. Two
 *  ways in, tell and find, then one kind at a time. */
import { useState, type ReactNode } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import type { Group } from '../../api'
import { useT } from '../../i18n'
import { useLanguages } from '../../i18n/server'
import { useLoad } from '../../live'
import { Button, Sheet } from '../../ui'
import { I } from '../../ui/icons'
import { useCalled } from '../../ui/people'
import { Av, Scr } from '../../ui/screen'
import { Tip } from '../../ui/Tip'
import type { Play } from '../throwback/types'
import { WrapList } from '../wrapped/Wraps'
import { day, useTitle, type Memory } from './memory'
import { playChain, takeUrls, time, usePlayer, type Notes } from './voice'
import { Privacy } from './Who'
import './memories.css'

const KINDS = ['all', 'voice', 'written', 'replies', 'wraps', 'throwback'] as const
type Kind = (typeof KINDS)[number]

export function Memories() {
  const t = useT()
  const navigate = useNavigate()
  const [search, setSearch] = useSearchParams()
  const [finding, setFinding] = useState(false)
  const { data: groups } = useLoad<Group[]>('/groups')
  const { data: stories } = useLoad<Memory[]>('/memories', ['plant'])
  const kind = (KINDS as readonly string[]).includes(search.get('kind') ?? '') ? (search.get('kind') as Kind) : 'all'
  const [g, who, words, old] = ['g', 'who', 'words', 'old'].map((key) => search.get(key) ?? '')
  // Kept in the address, so that coming back from a story finds the same place.
  const set = (changes: Record<string, string>) => {
    const next = new URLSearchParams(search)
    Object.entries(changes).forEach(([key, value]) => (value ? next.set(key, value) : next.delete(key)))
    setSearch(next, { replace: true })
  }
  const told = kind === 'all' || kind === 'voice' || kind === 'written'
  const [tab, kinds] = told || kind === 'replies' ? ['stories', KINDS.slice(0, 4)] as const : [kind, []] as const
  const narrowed = [g, who, words, old].filter(Boolean).length

  return (
    <Scr top={0} pad="calc(var(--sb) + 18px) 20px 120px" style={{ '--col': '860px' } as React.CSSProperties}>
      <h1>{t('memories.title')}</h1>
      <p style={{ margin: '8px 0 20px' }}>{t('memories.intro')}</p>
      <div className="two">
        <button type="button" className="big-choice" data-testid="memories.new" onClick={() => navigate(`/memories/new${g ? `?g=${g}` : ''}`)}>
          <span className="tl"><I.mic /></span>
          <span><b>{t('memories.tell')}</b><span className="mu sm">{t('memories.tell_text')}</span></span>
        </button>
        <button type="button" className="big-choice" data-testid="memories.find" onClick={() => setFinding(true)}>
          <span className="tl"><I.find /></span>
          <span><b>{t('memories.find')}</b><span className="mu sm">{narrowed ? t('memories.narrowed') : t('memories.find_text')}</span></span>
        </button>
      </div>
      <div className="tabs" role="group" aria-label={t('memories.kinds')}>
        {([['stories', ''], ['wraps', 'wraps'], ['throwback', 'throwback']] as const).map(([key, to]) => (
          <button key={key} type="button" aria-pressed={tab === key} data-testid={`memories.kind-${key}`} onClick={() => set({ kind: to })}>
            {t(`memories.tab.${key}`)}
          </button>
        ))}
      </div>
      {kinds.length > 0 && (
        <div className="sub-tabs" role="group" aria-label={t('memories.tab.stories')}>
          {kinds.map((key) => (
            <button key={key} type="button" aria-pressed={kind === key} data-testid={`memories.kind-${key}`} onClick={() => set({ kind: key === 'all' ? '' : key })}>
              {t(`memories.kind.${key}`)}
            </button>
          ))}
        </div>
      )}
      {told && <Tip id="memories" />}
      {narrowed > 0 && (
        <button type="button" className="chip on" style={{ marginBottom: 12 }} onClick={() => set({ g: '', who: '', words: '', old: '' })}>
          {t('memories.show_all')}<I.x />
        </button>
      )}
      {told && <Stories all={stories} groups={groups} pick={{ kind, g, who, words, old }} />}
      {told && kind !== 'written' && !narrowed && <VoiceNotes />}
      {kind === 'replies' && <Replies pick={{ g, who, words, old }} />}
      {kind === 'wraps' && <WrapList g={g} />}
      {kind === 'throwback' && <Throwbacks groups={groups?.filter((group) => !g || group.id === g)} />}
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
  const row = (title: string, options: { id: string; name: string }[], key: 'g' | 'who' | 'old') => (
    <fieldset>
      <legend style={{ fontWeight: 500, marginBottom: 8 }}>{title}</legend>
      <div className="chips">
        {options.map((one) => (
          <button key={one.id} type="button" className={`chip ${pick[key] === one.id ? 'on' : ''}`} aria-pressed={pick[key] === one.id} onClick={() => setPick({ ...pick, [key]: one.id })}>{one.name}</button>
        ))}
      </div>
    </fieldset>
  )
  return (
    <Sheet title={t('memories.find')} onClose={onClose}>
      <form className="st" onSubmit={(event) => { event.preventDefault(); onFind({ ...pick, words: pick.words.trim() }) }}>
        <input type="text" value={pick.words} maxLength={60} aria-label={t('memories.find_words')} placeholder={t('memories.find_words')} data-testid="memories.words" onChange={(event) => setPick({ ...pick, words: event.target.value })} />
        {groups && groups.length > 1 && row(t('memories.filter'), [{ id: '', name: t('memories.any_group') }, ...groups], 'g')}
        {people.length > 0 && row(t('memories.by_person'), [{ id: '', name: t('memories.anyone') }, ...people.map((p) => ({ id: p.id, name: called(p) }))], 'who')}
        {row(t('memories.by_date'), [{ id: '', name: t('memories.newest') }, { id: '1', name: t('memories.oldest') }], 'old')}
        <Button type="submit" data-testid="memories.go">{t('memories.find_go')}</Button>
      </form>
    </Sheet>
  )
}

const Empty = ({ icon, title, text }: { icon: ReactNode; title: string; text: string }) => (
  <div className="cd empty">{icon}<h3>{title}</h3><p style={{ marginTop: 4 }}>{text}</p></div>
)

function Stories({ all, groups, pick }: { all?: Memory[]; groups?: Group[]; pick: Pick & { kind: Kind } }) {
  const t = useT()
  if (!all) return <div className="st">{[0, 1, 2].map((i) => <div key={i} className="skel" />)}</div>
  const shown = order(all.filter((m) => has(m, pick) && (pick.kind === 'all' || (pick.kind === 'voice') === (m.kind === 'voice'))), pick.old)
  if (!shown.length) return <Empty icon={<I.book />} title={t(all.length ? 'memories.no_match' : 'memories.none')} text={t(all.length ? 'memories.no_match_text' : 'memories.none_text')} />
  return (
    <div className="cols">
      {shown.map((memory, i) => <Card key={memory.id} memory={memory} group={groups?.find((group) => group.id === memory.group_id)?.name} i={i} />)}
    </div>
  )
}

function Replies({ pick }: { pick: Pick }) {
  const t = useT()
  const navigate = useNavigate()
  const { data } = useLoad<Memory[]>('/memories?replies=true', ['plant'])
  if (!data) return <div className="skel" />
  const shown = order(data.filter((m) => m.to_story && has(m, pick)), pick.old)
  if (!shown.length) return <Empty icon={<I.chat />} title={t('memories.no_replies')} text={t('memories.no_replies_text')} />
  return (
    <div className="cols">
      {shown.map((m) => (
        <button key={m.id} type="button" className="cd" onClick={() => navigate(`/memories/${m.to_story!.id}`)}>
          <span className="rw">
            <Av id={m.author.id} name={m.author.name} />
            <span className="g">
              <b style={{ display: 'block' }}>{m.mine ? t('ui.common.you') : m.author.name}</b>
              <span className="mu sm">{t('memories.reply_to', { title: m.to_story!.title })}</span>
            </span>
          </span>
          {m.words && <span className="mem-peek" dir="auto" lang={m.lang}>{m.words}</span>}
        </button>
      ))}
    </div>
  )
}

function Throwbacks({ groups }: { groups?: Group[] }) {
  return <div className="st">{groups?.map((group) => <Told key={group.id} group={group} />)}</div>
}
/** A courtyard's photo games, the told ones and those still open to guess. */
function Told({ group }: { group: Group }) {
  const t = useT()
  const navigate = useNavigate()
  const { data } = useLoad<Play[]>(`/groups/${group.id}/games`, ['plant'])
  return (
    <section>
      <div className="sec"><h2>{group.name}</h2><button type="button" className="chip" onClick={() => navigate(`/play?g=${group.id}`)}>{t('memories.play')}</button></div>
      {data?.length === 0 && <p>{t('memories.no_games')}</p>}
      <div className="cols">
        {data?.map((p) => (
          <button key={p.id} type="button" className="cd rw play-row" onClick={() => navigate(`/play/${p.id}`)}>
            <img src={`/api/games/${p.id}/image`} alt="" loading="lazy" />
            <span className="g">
              <b>{p.state === 'done' || p.mine ? (p.answer ?? t('memories.guess')) : t('memories.guess')}</b>
              <span className="mu sm">{p.mine ? t('play.by_you') : t('play.by', { name: p.by })}</span>
            </span>
          </button>
        ))}
      </div>
    </section>
  )
}

function Card({ memory, group, i }: { memory: Memory; group?: string; i: number }) {
  const t = useT()
  const navigate = useNavigate()
  const title = useTitle()
  const languages = useLanguages()
  const language = languages?.find((l) => l.code === memory.lang)?.native_name
  return (
    <button type="button" className="cd in" style={{ ['--d' as string]: Math.min(i, 8) }} data-testid="memories.card" onClick={() => navigate(`/memories/${memory.id}`)}>
      <span className="rw">
        <Av id={memory.author.id} name={memory.author.name} />
        <span className="g">
          <h3 dir="auto" lang={memory.title ? memory.lang : undefined}>{title(memory)}</h3>
          <span className="mu sm">
            {memory.mine ? t('ui.common.you') : memory.author.name} · {day(memory.at)}
          </span>
        </span>
        {memory.audio && (
          <span className="mu sm rw" style={{ gap: 5 }}>
            <I.play style={{ width: 18, height: 18 }} />
            {time(memory.len)}
          </span>
        )}
      </span>
      {memory.words && (
        <span className="mem-peek" dir="auto" lang={memory.lang}>
          {memory.words}
        </span>
      )}
      {memory.state === 'working' && <span className="mem-peek">{t('memories.writing')}</span>}
      <span className="chips" style={{ marginTop: 12 }}>
        <Privacy memory={memory} group={group} />
        {language && (
          <span className="chip" lang={memory.lang}>
            <I.globe />
            {language}
          </span>
        )}
      </span>
    </button>
  )
}

/** Private recordings sent from one person to another, from before memories. */
function VoiceNotes() {
  const t = useT()
  const navigate = useNavigate()
  const { data: notes } = useLoad<Notes>('/voice', ['inbox'])
  const { playing, play, stop } = usePlayer()
  return (
    <>
      <div className="sec">
        <h2>{t('ui.memories.notes')}</h2>
      </div>
      <p className="sm">{t('memories.notes_text')}</p>
      {notes?.mine.map((note) => (
        <button
          key={note.id}
          type="button"
          className="li"
          aria-pressed={playing === note.id}
          // A note of yours has at most three takes; the first missing one ends it.
          onClick={() => (playing === note.id ? stop() : play(note.id, (done) => playChain(takeUrls(note.id, 3), done)))}
        >
          <Av name={t('ui.common.you')} />
          <span className="g">
            <b>{note.title}</b>
            <span className="mu sm">{t('ui.memories.mine', { time: time(note.len), names: note.to.join(', ') })}</span>
          </span>
          {playing === note.id ? <I.x /> : <I.play />}
        </button>
      ))}
      {notes?.received.map((note) => (
        <button key={note.id} type="button" className="li" onClick={() => navigate(`/memories/note/${note.id}`)}>
          <Av id={note.from.id} name={note.from.name} />
          <span className="g">
            <b>{note.title}</b>
            <span className="mu sm">{t('ui.memories.theirs', { name: note.from.name, time: time(note.len) })}</span>
          </span>
          <I.play />
        </button>
      ))}
      <Button variant="ghost" style={{ marginTop: 14 }} onClick={() => navigate('/memories/tell')}>
        {t('memories.send_note')}
      </Button>
    </>
  )
}
