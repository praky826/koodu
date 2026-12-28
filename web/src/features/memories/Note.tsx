/** One voice note sent to you: hear it, answer in your own voice, or call. */
import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { api } from '../../api'
import { useT } from '../../i18n'
import { useLoad } from '../../live'
import { Button, toast } from '../../ui'
import { I } from '../../ui/icons'
import { fileName, record, type Recording } from '../../ui/recorder'
import { Av, Foot, Hd, NoteBar, Scr } from '../../ui/screen'
import { useWordAudio } from '../../ui/Words'
import { newId, playChain, takeUrls, TAKE_MAX_S, usePlayer, type Circle, type Notes, type Received } from './voice'

export function Note() {
  const { id = '' } = useParams()
  const { data } = useLoad<Notes>('/voice', ['inbox'])
  const note = data?.received.find((n) => n.id === id)
  if (!note)
    return (
      <>
        <Hd title="" back="/memories" />
      </>
    )
  return <Open key={note.id} note={note} />
}

type Reply = { form: FormData }

function Open({ note }: { note: Received }) {
  const t = useT()
  const navigate = useNavigate()
  const { data: circles } = useLoad<Circle[]>('/stories/circles')
  const player = usePlayer()
  const words = useWordAudio('note', note.id)
  const playing = player.playing || (words.playing ? 'note' : undefined)
  const play = player.play
  const stop = () => {
    player.stop()
    words.stop()
  }
  const [state, setState] = useState<'idle' | 'starting' | 'recording' | 'sending' | 'failed'>('idle')
  const recorder = useRef<Recording>(undefined)
  const failed = useRef<Reply>(undefined)
  const gone = useRef(false)
  const name = note.from.name

  useEffect(() => {
    gone.current = false
    return () => {
      gone.current = true
      recorder.current?.cancel()
    }
  }, [])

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

  const send = (reply: Reply) => {
    setState('sending')
    api('POST', '/voice', reply.form).then(
      () => {
        failed.current = undefined
        setState('idle')
        toast(t('ui.note.sent', { name }))
      },
      () => {
        failed.current = reply
        setState('failed')
        toast(t('ui.share.failed'))
      },
    )
  }

  const finish = async () => {
    const running = recorder.current
    if (!running) return
    recorder.current = undefined
    setState('sending')
    const { blob, seconds } = await running.stop()
    if (gone.current) return
    if (!blob.size) return setState('idle')
    const form = new FormData()
    form.append('client_id', newId())
    form.append('lens', JSON.stringify([Math.min(TAKE_MAX_S, Math.max(0.1, seconds))]))
    form.append('reply_to', note.id)
    form.append('file', blob, fileName(blob, 'reply'))
    send({ form })
  }

  const reply = async () => {
    if (state === 'recording') return finish()
    if (state === 'failed' && failed.current) return send(failed.current)
    stop()
    setState('starting')
    try {
      const started = await record({ maxS: TAKE_MAX_S, onTick: (s) => s >= TAKE_MAX_S && void finish() })
      if (gone.current) return started.cancel()
      recorder.current = started
      setState('recording')
    } catch {
      setState('idle')
      toast(t('ui.ask.mic_unavailable'))
    }
  }

  // A grandparent has no account, and someone who shares no group cannot be called.
  const callable = circles?.some((c) => c.person_id === note.from.id)

  return (
    <>
      <Hd title={t('ui.memories.notes')} back="/memories" />
      <Scr pad="6px 20px 230px">
        <Av name={name} size={84} />
        <p style={{ marginTop: 18 }}>{t('ui.note.from', { name })}</p>
        <h1 style={{ fontSize: 31, marginTop: 4 }}>{note.title}</h1>
        <NoteBar len={note.len} playing={!!playing} onToggle={toggle} label={t(playing ? 'ui.note.stop' : 'ui.note.play')} />
        {note.text && <p style={{ fontSize: 20, marginTop: 18, color: 'var(--ink)' }}>“{note.text}”</p>}
      </Scr>
      <Foot plain style={{ bottom: 20 }}>
        <Button disabled={state === 'sending' || state === 'starting'} onClick={() => void reply()}>
          <I.mic />
          {t(
            state === 'recording'
              ? 'ui.note.listening'
              : state === 'sending'
                ? 'ui.share.sending'
                : state === 'failed'
                  ? 'ui.share.retry'
                  : 'ui.note.reply',
          )}
        </Button>
        {callable && (
          <Button
            variant="quiet"
            onClick={() =>
              window.dispatchEvent(new CustomEvent('koodu:call-person', { detail: { id: note.from.id, name, title: note.title } }))
            }
          >
            <I.call />
            {t('ui.note.call', { name })}
          </Button>
        )}
        <Button variant="quiet" style={{ minHeight: 44 }} onClick={() => navigate('/')}>
          {t('ui.common.done')}
        </Button>
      </Foot>
    </>
  )
}
