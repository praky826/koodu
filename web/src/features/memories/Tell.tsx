/**
 * Send a voice note: three questions answered aloud, then who hears it. The recordings are
 * held in memory until sent and dropped on leaving. Without a microphone nothing is
 * recorded: a pretend recording must never reach real people.
 */
import { useEffect, useRef, useState } from 'react'
import { api } from '../../api'
import { useT } from '../../i18n'
import { useLoad } from '../../live'
import { Button, toast } from '../../ui'
import { I } from '../../ui/icons'
import { fileName } from '../../ui/recorder'
import { Av, Foot, Hd, Listen, NoteBar, Scr, useBack, useNewHeading, Wait } from '../../ui/screen'
import { usePlants } from '../plant/store'
import { Booth } from './Booth'
import { useLeaving } from './leaving'
import { Speak, type Take } from './Speak'
import { newId, playChain, time, usePlayer, type Circle, type Mine, type Notes } from './voice'

const SETS = ['day', 'laugh', 'food']
const LEVELS = ['closest', 'close', 'wider']

export function Tell() {
  const t = useT()
  const goBack = useBack()
  const plants = usePlants()
  const { data: notes } = useLoad<Notes>('/voice')
  const near = useLoad<Circle[]>('/stories/circles')
  const [chosen, setChosen] = useState<number>()
  const [q, setQ] = useState(0)
  const [sharing, setSharing] = useState(false)
  const [takes, setTakes] = useState<(Take | undefined)[]>([])
  const [busy, setBusy] = useState(false)
  const [to, setTo] = useState<Record<string, boolean>>({})
  const [sending, setSending] = useState<'no' | 'yes' | 'failed'>('no')
  const { playing, play, stop } = usePlayer()
  const client = useRef('')
  const gone = useRef(false)
  const heading = useNewHeading(sharing ? 'who' : q)
  const got = takes.filter((take): take is Take => !!take)
  const stepBack = () => {
    stop()
    if (sharing) setSharing(false)
    else setQ(q - 1)
  }
  const { leave, go, asking } = useLeaving(busy || got.length > 0, () => goBack('/memories'), (sharing || q > 0) && !busy ? stepBack : undefined)
  useEffect(() => {
    gone.current = false
    return () => {
      gone.current = true
    }
  }, [])

  // The next set each time, by how many you have told.
  const set = chosen ?? (notes?.mine.length ?? 0) % SETS.length
  const key = `ui.ask.${SETS[set]}`
  const question = t(`${key}.q${q + 1}`)
  const length = got.reduce((sum, take) => sum + take.seconds, 0)
  const done = takes[q]

  if (!sharing)
    return (
      <>
        <Booth
          title={t('memories.send_note')}
          small={t('ui.ask.progress', { n: q + 1 })}
          bars={{ at: q + 1, of: 3 }}
          back={leave}
          plant={plants?.[0]}
          from={t('ui.ask.asks')}
          listen={<Listen text={question} kind="line" id={`${key}.q${q + 1}`} />}
          heading={heading}
          question={question}
          under={q === 0 && !done && (
            <div className="booth-do">
              <button type="button" className="mem-link" disabled={busy} onClick={() => setChosen((set + 1) % SETS.length)}><I.flip />{t('ui.ask.other')}</button>
            </div>
          )}
        >
          <Speak
            key={q}
            write={false}
            take={done}
            onBusy={(now) => {
              if (now) setChosen(set) // no other questions once an answer has begun
              setBusy(now)
            }}
            onTake={(take) => {
              client.current = '' // a changed story is a new note
              setTakes(Object.assign([...takes], { [q]: take }))
            }}
          />
        </Booth>
        {!busy && got.length > 0 && (
          <Foot>
            {done
              ? <Button onClick={() => (q < 2 ? setQ(q + 1) : setSharing(true))}>{t(q < 2 ? 'ui.ask.next' : 'ui.ask.choose')}</Button>
              : <Button variant="quiet" onClick={() => setSharing(true)}>{t('ui.ask.enough')}</Button>}
          </Foot>
        )}
        {asking}
      </>
    )

  const people = [...(near.data ?? [])].sort((a, b) => LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level))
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
        if (!gone.current) go()
      },
      () => !gone.current && setSending('failed'),
    )
  }

  return (
    <>
      <Hd title={t('ui.share.title')} back={leave} />
      <Scr pad="4px 20px 24px">
        <h1 ref={heading} tabIndex={-1}>{t(`${key}.title`)}</h1>
        <NoteBar
          len={time(Math.round(length))}
          playing={!!playing}
          onToggle={() => (playing ? stop() : play('mine', (end) => playChain(got.map((take) => take.url), end)))}
          label={t(playing ? 'ui.share.stop' : 'ui.share.play')}
        />
        <div className="sec" style={{ marginBottom: 4 }}><h2>{t('ui.share.who')}</h2></div>
        <p className="sm" style={{ marginBottom: 12 }}>{t('ui.share.picked')}</p>
        {near.data ? (
          <div className="list">
            {people.map((person) => (
              <label key={person.person_id} className="li tick">
                <input type="checkbox" checked={isPicked(person)} onChange={() => setTo((before) => ({ ...before, [person.person_id]: !isPicked(person) }))} />
                <Av id={person.person_id} name={person.name} size={40} />
                <span className="g"><b>{person.name}</b><span className="mu sm">{t(`ui.share.${person.level}`)}</span></span>
              </label>
            ))}
          </div>
        ) : <Wait load={near} />}
        {sending === 'failed' && <p className="error" role="alert" style={{ marginTop: 16 }}>{t('ui.share.failed')}</p>}
      </Scr>
      <Foot>
        {/* Without anybody chosen it says what is missing. */}
        <Button disabled={sending === 'yes'} variant={picked.length ? 'primary' : 'ghost'} onClick={send}>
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
      {asking}
    </>
  )
}
