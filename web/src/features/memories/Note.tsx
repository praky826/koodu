/** One voice note sent to you: hear it, answer in your own voice, or call. */
import { useEffect, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import { api } from '../../api'
import { useT } from '../../i18n'
import { useLoad } from '../../live'
import { Button, Sheet, toast } from '../../ui'
import { I } from '../../ui/icons'
import { useCalled } from '../../ui/people'
import { fileName } from '../../ui/recorder'
import { Av, Foot, Hd, NoteBar, Scr, Wait } from '../../ui/screen'
import { useWordAudio } from '../../ui/Words'
import { ringPerson } from '../calls/ringPerson'
import { useLeaving } from './leaving'
import { Speak, type Take } from './Speak'
import { newId, playChain, takeUrls, usePlayer, type Circle, type Notes, type Received } from './voice'
import './memories.css'

export function Note() {
  const { id = '' } = useParams()
  const t = useT()
  const load = useLoad<Notes>('/voice', ['inbox'])
  const note = load.data?.received.find((n) => n.id === id)
  if (note) return <Open key={note.id} note={note} />
  return (
    <>
      <Hd title={t('ui.memories.notes')} back="/memories" />
      <Scr>{load.data ? <div className="missing"><I.mic /><p>{t('memories.gone')}</p></div> : <Wait load={load} heights={[84, 60, 80]} />}</Scr>
    </>
  )
}

function Open({ note }: { note: Received }) {
  const t = useT()
  const called = useCalled()
  const { data: circles } = useLoad<Circle[]>('/stories/circles')
  const player = usePlayer()
  const words = useWordAudio('note', note.id)
  const playing = player.playing || (words.playing ? 'note' : undefined)
  const play = player.play
  const stop = () => {
    player.stop()
    words.stop()
  }
  const [answering, setAnswering] = useState(false)
  const name = called(note.from)
  const toggle = () => {
    if (playing) return stop()
    if (!note.takes && note.text) words.play(note.text, 'en')
    else
      play('note', (done) => {
        if (note.takes) return playChain(takeUrls(note.id, note.takes), done)
        toast(t('ui.note.no_sound'))
        const timer = setTimeout(done, 3000)
        return () => clearTimeout(timer)
      })
    void api('POST', `/voice/${note.id}/heard`).catch(() => {})
  }

  // A grandparent has no account, and someone who shares no group cannot be called.
  const callable = circles?.some((c) => c.person_id === note.from.id)

  return (
    <>
      <Hd title={t('ui.memories.notes')} back="/memories" />
      <Scr pad="24px 20px 24px">
        <div className="mem-note">
          <Av id={note.from.id} name={note.from.name} size={112} />
          <p>{t('ui.note.from', { name })}</p>
          <h1 className="lead">{note.title}</h1>
        </div>
        <NoteBar len={note.len} playing={!!playing} onToggle={toggle} label={t(playing ? 'ui.note.stop' : 'ui.note.play')} />
        {note.text && <p className="read" style={{ marginTop: 24 }}>“{note.text}”</p>}
      </Scr>
      <Foot>
        <div className="pair mem-answer">
          <Button variant={callable ? 'ghost' : 'primary'} onClick={() => { stop(); setAnswering(true) }}><I.mic />{t('memories.reply')}</Button>
          {callable && <Button variant="call" onClick={() => ringPerson({ id: note.from.id, name, title: note.title })}><I.call />{t('ui.note.call', { name })}</Button>}
        </div>
      </Foot>
      {answering && <Answer note={note} name={name} onClose={() => setAnswering(false)} />}
    </>
  )
}

/** Your voice back to them, and to nobody else. */
function Answer({ note, name, onClose }: { note: Received; name: string; onClose: () => void }) {
  const t = useT()
  const [take, setTake] = useState<Take>()
  const [busy, setBusy] = useState(false)
  const [state, setState] = useState<'idle' | 'sending' | 'failed'>('idle')
  const client = useRef(newId())
  const gone = useRef(false)
  const { leave, asking } = useLeaving(busy || !!take, onClose)
  useEffect(() => {
    gone.current = false
    return () => {
      gone.current = true
    }
  }, [])
  const send = async () => {
    setState('sending')
    const form = new FormData()
    form.append('client_id', client.current)
    form.append('lens', JSON.stringify([take!.seconds]))
    form.append('reply_to', note.id)
    form.append('file', take!.blob, fileName(take!.blob, 'reply'))
    try {
      await api('POST', '/voice', form)
      toast(t('ui.note.sent', { name }))
      if (!gone.current) onClose()
    } catch {
      if (!gone.current) setState('failed')
    }
  }
  return (
    <Sheet title={t('memories.reply_title', { name })} onClose={leave} face={<Av id={note.from.id} name={note.from.name} size={48} />}
      foot={
        <Button disabled={busy || !take || state === 'sending'} onClick={() => void send()}>
          {t(state === 'sending' ? 'ui.share.sending' : state === 'failed' ? 'ui.share.retry' : 'memories.send_reply')}
        </Button>
      }>
      <Speak write={false} take={take} onBusy={setBusy} onTake={(next) => { client.current = newId(); setState('idle'); setTake(next) }} />
      {state === 'failed' && <p className="error" role="alert">{t('ui.share.failed')}</p>}
      {asking}
    </Sheet>
  )
}
