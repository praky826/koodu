/**
 * Tell your story: three questions answered aloud, then who hears it. The recordings are
 * held in memory until sent and dropped on leaving. Without a microphone nothing is
 * recorded: a pretend recording must never reach real people.
 */
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../../api'
import { useT } from '../../i18n'
import { useLoad } from '../../live'
import { Button, toast } from '../../ui'
import { I } from '../../ui/icons'
import { fileName, record, type Recording } from '../../ui/recorder'
import { Foot, Hd, Listen, NoteBar, Op, Scr } from '../../ui/screen'
import { newId, playChain, TAKE_MAX_S, time, usePlayer, type Circle, type Mine, type Notes } from './voice'

const SETS = ['day', 'laugh', 'food']
const LEVELS = ['closest', 'close', 'wider']

type Take = { blob: Blob; seconds: number; url: string }

export function Tell() {
  const t = useT()
  const navigate = useNavigate()
  const { data: notes } = useLoad<Notes>('/voice')
  const { data: circles } = useLoad<Circle[]>('/stories/circles')
  const [chosen, setChosen] = useState<number>()
  const [q, setQ] = useState(0)
  const [sharing, setSharing] = useState(false)
  const [takes, setTakes] = useState<(Take | undefined)[]>([])
  const [mic, setMic] = useState<'off' | 'starting' | 'on' | 'stopping'>('off')
  const [elapsed, setElapsed] = useState(0)
  const [to, setTo] = useState<Record<string, boolean>>({})
  const [sending, setSending] = useState<'no' | 'yes' | 'failed'>('no')
  const { playing, play, stop } = usePlayer()
  const recorder = useRef<Recording>(undefined)
  const client = useRef('')
  const urls = useRef<string[]>([])
  const gone = useRef(false)

  useEffect(() => {
    gone.current = false
    return () => {
      gone.current = true
      recorder.current?.cancel()
      urls.current.forEach((url) => URL.revokeObjectURL(url))
    }
  }, [])

  // The next set each time, by how many you have told.
  const set = chosen ?? (notes?.mine.length ?? 0) % SETS.length
  const key = `ui.ask.${SETS[set]}`
  const question = t(`${key}.q${q + 1}`)
  const got = takes.filter((take): take is Take => !!take)
  const length = got.reduce((sum, take) => sum + take.seconds, 0)
  const done = takes[q]

  const start = async () => {
    stop()
    setChosen(set)
    setElapsed(0)
    setMic('starting')
    try {
      const started = await record({
        maxS: TAKE_MAX_S,
        onTick: (seconds) => {
          setElapsed(seconds)
          if (seconds >= TAKE_MAX_S) void finish()
        },
      })
      if (gone.current) return started.cancel()
      recorder.current = started
      setMic('on')
    } catch {
      setMic('off')
      toast(t('ui.ask.mic_unavailable'))
    }
  }

  const finish = async () => {
    const running = recorder.current
    if (!running) return
    recorder.current = undefined
    setMic('stopping')
    const { blob, seconds } = await running.stop()
    if (gone.current) return
    setMic('off')
    if (!blob.size) return
    const url = URL.createObjectURL(blob)
    urls.current.push(url)
    client.current = '' // a changed story is a new note
    setTakes((before) => {
      const next = [...before]
      next[q] = { blob, seconds: Math.min(TAKE_MAX_S, Math.max(0.1, seconds)), url }
      return next
    })
  }

  const share = () => {
    stop()
    setSharing(true)
  }

  if (!sharing) {
    const recording = mic === 'on'
    return (
      <>
        <Hd title={t('ui.ask.title')} back="/memories" right={<Listen text={question} kind="line" id={`${key}.q${q + 1}`} />} />
        <Scr pad="6px 20px 250px">
          <div className="sgs" role="img" aria-label={t('ui.ask.progress', { n: q + 1 })}>
            {[0, 1, 2].map((i) => (
              <i key={i} className={i <= q ? 'on' : ''} />
            ))}
          </div>
          <p style={{ marginTop: 18 }}>{t('ui.ask.asks')}</p>
          <h1 style={{ marginTop: 6 }}>{question}</h1>
          {q === 0 && !done && mic === 'off' && (
            <Button variant="quiet" className="flush" style={{ width: 'auto' }} onClick={() => setChosen((set + 1) % SETS.length)}>
              {t('ui.ask.other')}
            </Button>
          )}
        </Scr>
        <div className="abs ct" style={{ left: 20, right: 20, bottom: 'max(24px, env(safe-area-inset-bottom))' }}>
          <button
            type="button"
            aria-label={t(recording ? 'ui.ask.stop' : 'ui.ask.record')}
            className={recording ? 'dot' : ''}
            disabled={mic === 'starting' || mic === 'stopping'}
            onClick={() => void (recording ? finish() : start())}
            style={{
              width: 92,
              height: 92,
              borderRadius: '50%',
              background: recording ? 'var(--clay)' : 'var(--go)',
              color: recording ? 'var(--on-clay)' : 'var(--dk)',
              display: 'inline-grid',
              placeItems: 'center',
            }}
          >
            {recording ? <I.x /> : <I.mic />}
          </button>
          <p style={{ margin: '10px 0 14px', fontVariantNumeric: 'tabular-nums' }}>
            {recording
              ? t('ui.ask.listening', { time: time(elapsed) })
              : done
                ? t('ui.ask.recorded', { time: time(Math.max(1, Math.round(done.seconds))) })
                : t('ui.ask.talk')}
          </p>
          {done && mic === 'off' && (
            <Button onClick={() => (q < 2 ? setQ(q + 1) : share())}>{t(q < 2 ? 'ui.ask.next' : 'ui.ask.choose')}</Button>
          )}
          {q > 0 && !done && mic === 'off' && (
            <Button variant="quiet" onClick={share}>
              {t('ui.ask.enough')}
            </Button>
          )}
        </div>
      </>
    )
  }

  const people = [...(circles ?? [])].sort((a, b) => LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level))
  const isPicked = (person: Circle) => to[person.person_id] ?? person.level === 'closest'
  const picked = people.filter(isPicked).map((person) => person.person_id)

  const send = () => {
    if (!picked.length || !got.length) return
    stop()
    setSending('yes')
    const form = new FormData()
    form.append('client_id', (client.current ||= newId()))
    form.append('title', t(`${key}.title`))
    form.append('lens', JSON.stringify(got.map((take) => take.seconds)))
    form.append('to', JSON.stringify(picked))
    got.forEach((take, n) => form.append('file', take.blob, fileName(take.blob, `take${n}`)))
    api<Mine>('POST', '/voice', form).then(
      (sent) => {
        toast(t('ui.share.sent', { names: sent.to.join(', ') }))
        if (!gone.current) navigate('/memories')
      },
      () => {
        toast(t('ui.share.failed'))
        if (!gone.current) setSending('failed')
      },
    )
  }

  const back = () => {
    stop()
    setSharing(false)
  }

  return (
    <>
      <Hd title={t('ui.share.title')} back={back} />
      <Scr pad="6px 20px 120px">
        <h1>{t(`${key}.title`)}</h1>
        <NoteBar
          len={time(Math.round(length))}
          playing={!!playing}
          onToggle={() =>
            playing
              ? stop()
              : play('mine', (end) =>
                  playChain(
                    got.map((take) => take.url),
                    end,
                  ),
                )
          }
          label={t(playing ? 'ui.share.stop' : 'ui.share.play')}
        />
        <h2 style={{ marginTop: 26 }}>{t('ui.share.who')}</h2>
        <p className="sm">{t('ui.share.picked')}</p>
        <div className="st" style={{ marginTop: 10 }}>
          {people.map((person) => (
            <Op
              key={person.person_id}
              on={isPicked(person)}
              onClick={() => setTo((before) => ({ ...before, [person.person_id]: !isPicked(person) }))}
              right={<span className="mu sm">{t(`ui.share.${person.level}`)}</span>}
            >
              {person.name}
            </Op>
          ))}
        </div>
      </Scr>
      <Foot>
        <Button disabled={sending === 'yes'} style={picked.length ? undefined : { opacity: 0.45 }} onClick={send}>
          {sending === 'yes'
            ? t('ui.share.sending')
            : !picked.length
              ? t('ui.share.pick')
              : sending === 'failed'
                ? t('ui.share.retry')
                : picked.length === 1
                  ? t('ui.share.send_one')
                  : t('ui.share.send_many', { n: picked.length })}
        </Button>
      </Foot>
    </>
  )
}
