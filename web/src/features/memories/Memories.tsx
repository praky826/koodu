/** The library: stories shared with you and your own, then private voice notes. */
import { useNavigate, useSearchParams } from 'react-router-dom'
import type { Group } from '../../api'
import { useT } from '../../i18n'
import { useLanguages } from '../../i18n/server'
import { useLoad } from '../../live'
import { Button } from '../../ui'
import { I } from '../../ui/icons'
import { Av, Scr } from '../../ui/screen'
import { day, useTitle, type Memory } from './memory'
import { playChain, takeUrls, time, usePlayer, type Notes } from './voice'
import { Privacy } from './Who'
import './memories.css'

export function Memories() {
  const t = useT()
  const navigate = useNavigate()
  const [search, setSearch] = useSearchParams()
  const { data: groups } = useLoad<Group[]>('/groups')
  const picked = search.get('g') ?? ''
  const g = groups?.some((group) => group.id === picked) ? picked : ''
  const { data: all } = useLoad<Memory[]>('/memories', ['plant'])
  const shown = all?.filter((memory) => !g || memory.group_id === g)
  const nameOf = (id: string) => groups?.find((group) => group.id === id)?.name

  return (
    <Scr top={0} pad="calc(var(--sb) + 6px) 16px 130px">
      <h1 style={{ minHeight: 48 }}>{t('memories.title')}</h1>
      <p>{t('memories.intro')}</p>
      <Button style={{ margin: '16px 0' }} data-testid="memories.new" onClick={() => navigate(`/memories/new${g ? `?g=${g}` : ''}`)}>
        <I.mic />
        {t('memories.new')}
      </Button>
      {groups && groups.length > 1 && (
        <div className="mem-filter" role="group" aria-label={t('memories.filter')}>
          {[{ id: '', name: t('memories.all') }, ...groups].map((group) => (
            <button
              key={group.id}
              type="button"
              className={`chip ${g === group.id ? 'on' : ''}`}
              aria-pressed={g === group.id}
              onClick={() => setSearch(group.id ? { g: group.id } : {}, { replace: true })}
            >
              {group.name}
            </button>
          ))}
        </div>
      )}
      <div className="st" style={{ marginTop: 14 }}>
        {!shown && [0, 1, 2].map((i) => <div key={i} className="skel" />)}
        {shown?.length === 0 && (
          <div className="cd empty">
            <I.book />
            <h3>{t('memories.none')}</h3>
            <p style={{ marginTop: 4 }}>{t('memories.none_text')}</p>
          </div>
        )}
        {shown?.map((memory, i) => (
          <Card key={memory.id} memory={memory} group={nameOf(memory.group_id)} i={i} />
        ))}
      </div>
      <VoiceNotes />
    </Scr>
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
        <Av name={memory.author.name} />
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
          <Av name={note.from.name} />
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
