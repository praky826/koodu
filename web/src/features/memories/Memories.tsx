/** Your voice notes and those sent to you, and every group's wrap. */
import { useNavigate } from 'react-router-dom'
import { useT } from '../../i18n'
import { useLoad } from '../../live'
import { Button } from '../../ui'
import { I } from '../../ui/icons'
import { Av, Scr } from '../../ui/screen'
import { playChain, takeUrls, time, usePlayer, type Notes } from './voice'

type Wrap = { group_id: string; name: string; week_start: string | null; ready: boolean; quiet: boolean }

const WRAPBG = ['#b81e5b,#4b2bbd 55%,#0b6e60', '#4b2bbd,#0b4f8a 55%,#0b6e60', '#9c3d00,#b81e5b 60%,#4b2bbd', '#3d4a45,#1d5a3b']

export function Memories() {
  const t = useT()
  const navigate = useNavigate()
  const { data: notes } = useLoad<Notes>('/voice', ['inbox'])
  const { data: wraps } = useLoad<Wrap[]>('/wraps', ['inbox', 'wrapped'])
  const { playing, play, stop } = usePlayer()

  return (
    <Scr top={0} pad="calc(var(--sb) + 6px) 20px 120px">
      <div className="rw" style={{ minHeight: 56 }}>
        <h1>{t('ui.memories.title')}</h1>
      </div>
      <h2 style={{ marginTop: 12 }}>{t('ui.memories.notes')}</h2>
      <p className="sm">{t('ui.memories.hint')}</p>
      <Button style={{ margin: '12px 0 6px' }} onClick={() => navigate('/memories/tell')}>
        <I.mic />
        {t('ui.memories.tell')}
      </Button>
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
      {notes && !notes.mine.length && !notes.received.length && <p className="sm">{t('ui.memories.none')}</p>}
      <h2 style={{ marginTop: 28 }}>{t('ui.memories.wraps')}</h2>
      {wraps?.map((wrap, i) => {
        const look = { background: `linear-gradient(135deg,${WRAPBG[i % WRAPBG.length]})` }
        const name = (
          <b>
            {wrap.name}
            <br />
            {t('ui.memories.wrapped')}
          </b>
        )
        return wrap.ready ? (
          <button key={wrap.group_id} type="button" className="wrapcard" style={look} onClick={() => navigate(`/g/${wrap.group_id}/wrapped`)}>
            <span className="sm">{t(wrap.quiet ? 'ui.memories.quiet_week' : 'ui.memories.saturday')}</span>
            {name}
            <span>{t('ui.memories.play')}</span>
          </button>
        ) : (
          <div key={wrap.group_id} className="wrapcard" style={look}>
            {name}
            <span>{t('ui.memories.not_ready')}</span>
          </div>
        )
      })}
    </Scr>
  )
}
