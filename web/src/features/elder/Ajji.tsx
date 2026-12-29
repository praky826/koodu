/**
 * /g/:id/ajji: the grandparent's latest message, what they hear, and what the group can do
 * about the calls. How a call went is told only to the person who rang it, in RingPopup.
 */
import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { api, ApiError, type GroupWithMembers } from '../../api'
import { useMe } from '../../auth'
import { emit } from '../../bus'
import { useT } from '../../i18n'
import { SeeTranslation } from '../../i18n/SeeTranslation'
import { useLoad, useSync } from '../../live'
import { mark } from '../../tulsi'
import { Button, toast } from '../../ui'
import { I } from '../../ui/icons'
import { Av, Foot, Hd, Li, Scr } from '../../ui/screen'
import { useWordAudio, Words } from '../../ui/Words'
import { AddForm } from './AddForm'
import { Handset } from './Handset'
import { ModelsCall } from './ModelsCall'
import { RingPopup, useRing } from './Ring'
import type { ElderCard, Play, Ringing } from './types'

type Note = { id: string; kind: 'elder'; text: string; lang: string; sent_at: string }

/** The word for each time a call can be at; 18 is what a group gets without choosing. */
const HOURS: Record<number, string> = { 10: 'ui.ajji.ten_am', 18: 'ui.ajji.six_pm', 19: 'ui.ajji.seven_pm' }

/** The prototype's sample call, in Kannada. Its English is in content/. */
const SAMPLE = [
  { elder: false, kn: 'ನಮಸ್ಕಾರ ಅಜ್ಜಿ. ಕುಟುಂಬದ ಸುದ್ದಿ ಹೇಳಲೇ?', key: 'ui.ajji.sample_hello' },
  { elder: true, kn: 'ಹೇಳು, ಹೇಳು.', key: 'ui.ajji.sample_yes' },
  { elder: false, kn: 'ಅಮ್ಮ ಒಂದು ಫೋಟೋ ಹಂಚಿಕೊಂಡಿದ್ದಾರೆ.', key: 'ui.ajji.sample_photo' },
  { elder: true, kn: 'ಸರಿಯಾಗಿ ಊಟ ಮಾಡಿ ಅಂತ ಹೇಳು.', key: 'ui.ajji.sample_reply' },
]

export function Ajji() {
  const t = useT()
  const me = useMe()
  const navigate = useNavigate()
  const now = useSync()?.world.now
  const { id = '' } = useParams()
  const path = `/groups/${id}/elder`
  const { data: group, error } = useLoad<GroupWithMembers>(`/groups/${id}`)
  const { data: card, reload } = useLoad<ElderCard>(path, ['elder', 'snaps', 'plant'])
  const { data: snaps } = useLoad<{ items: ({ kind: string } & Omit<Note, 'kind'>)[] }>(`/groups/${id}/snaps`, ['elder', 'snaps'])
  const [removing, setRemoving] = useState(false)
  const [call, setCall] = useState<Play>()
  const [busy, setBusy] = useState(false)
  const ring = useRing(path)
  const voice = useWordAudio('elder_note', snaps?.items.find((item) => item.kind === 'elder')?.id ?? '')
  const back = `/g/${id}`

  if (error)
    return (
      <>
        <Hd title="" back="/" />
        <Scr pad="6px 20px 30px">
          <p role="alert">{t(error.messageKey)}</p>
        </Scr>
      </>
    )
  if (!group || !card) return <Hd title="" back={back} />

  const report = (problem: ApiError) => {
    if (problem.code !== 'nothing_new') toast(t(problem.messageKey))
    void reload()
  }
  /** `rings`: their real phone, otherwise a call played here. */
  const start = (rings: boolean) => {
    setBusy(true)
    if (rings) ring.begin()
    api<Play | Ringing>('POST', `${path}/play`)
      .then(
        (started) => {
          if (started.mode === 'phone') return ring.placed()
          ring.clear()
          setCall(started)
        },
        (problem: ApiError) => {
          if (!rings) return report(problem)
          ring.refused(problem)
          void reload()
        },
      )
      .finally(() => setBusy(false))
  }
  /** Someone just added is asked at once, on their own phone; or it says why not. */
  const saved = (added: ElderCard) => {
    void reload()
    if (added.ask_now) return start(true)
    if (added.rings) ring.skipped('ui.ajji.ask_later')
    toast(t(added.rings ? 'ui.ajji.ask_later' : added.mode === 'phone' ? 'ui.ajji.not_listed' : 'elder.no_phones'))
  }

  if (card.status === 'none')
    return (
      <>
        <Hd title={t('ui.ajji.add')} back={back} />
        <Scr pad="6px 20px 40px">
          <AddForm group={group} mode={card.mode} onSaved={saved} />
        </Scr>
      </>
    )

  const name = card.name
  const note = snaps?.items.find((item) => item.kind === 'elder')
  const time = t(HOURS[card.hour] ?? HOURS[18])

  const closed = () => {
    setCall(undefined)
    void reload()
  }
  const play = () => {
    if (busy || ring.state === 'calling') return ring.show() // still ringing: say so, do not ask again
    start(!!card.rings)
  }
  const remove = () =>
    api('DELETE', path).then(() => {
      setRemoving(false)
      void reload()
    }, report)

  /** A message of today that was not yet heard here goes to the plant. */
  const effect = () => {
    const day = (when: string | number) => new Date(when).toLocaleDateString('en-CA', { timeZone: me.tz })
    const key = `koodu_elder_heard_${note?.id}`
    const fresh = !!note && day(note.sent_at) === day(now ?? Date.now()) && !localStorage.getItem(key)
    if (note) localStorage.setItem(key, '1')
    if (!fresh) return navigate(back)
    mark(id, 'elder', now)
    navigate(back, { state: { contact: 'elder' } })
  }

  return (
    <>
      <Hd title={t('ui.ajji.title', { name })} back={back} />
      <Scr pad="6px 20px 120px">
        {note ? (
          <>
            <p>{t('ui.ajji.message', { name, group: group.name })}</p>
            <p lang={note.lang} dir="auto" style={{ fontSize: 23, lineHeight: 1.5, color: 'var(--ink)', marginTop: 4 }}>
              “{note.text}”
            </p>
            <div className="rw">
              <div className="g">
                <SeeTranslation kind="elder" id={note.id} lang={note.lang} />
              </div>
              <button type="button" className="rd" aria-label={t('ui.common.read_aloud')} style={{ color: 'var(--go)' }}
                onClick={() => voice.play(note.text, note.lang)}>
                <I.snd />
              </button>
            </div>
          </>
        ) : (
          snaps && <p>{t('ui.ajji.none', { name })}</p>
        )}
        {card.wants_call && (
          <div className="rw" style={{ background: 'var(--soft)', borderRadius: 14, padding: '14px 16px', marginTop: 14 }}>
            <I.call />
            <span className="g">{t('ui.ajji.call_back', { names: group.name })}</span>
          </div>
        )}
        {card.call_time && (
          <div style={{ marginTop: 10 }}>
            <p className="sm">{t('ui.ajji.call_time')}</p>
            <Words kind="call_time" id={id} text={card.call_time.text} lang={card.call_time.lang} />
          </div>
        )}

        <p className="sm" style={{ marginTop: 22 }}>{t('ui.ajji.how', { time })}</p>
        <details className="more">
          <summary>{t('ui.ajji.hears', { name })}</summary>
        {SAMPLE.map((line) => {
          const english = t(line.key, { name: line.key === 'ui.ajji.sample_photo' ? 'Amma' : name })
          return (
            <div key={line.key} style={{ padding: '12px 0', borderBottom: '1px solid var(--line)' }}>
              <b className="sm" style={{ color: 'var(--go)' }}>{line.elder ? name : t('ui.common.koodu')}</b>
              {card.lang === 'kn' ? (
                <>
                  <p lang="kn" style={{ color: 'var(--ink)', fontSize: 20 }}>{line.kn}</p>
                  <p className="sm">{english}</p>
                </>
              ) : (
                <p style={{ color: 'var(--ink)', fontSize: 20 }}>{english}</p>
              )}
            </div>
          )
        })}
        </details>
        <p className="sm" style={{ marginTop: 14 }}>{t('ui.ajji.private')}</p>

        <section data-testid="elder.card" style={{ marginTop: 28 }}>
          <div className="li">
            <Av name={name} />
            <span className="g">
              <b>{name}</b>
              <span className="mu sm">{t(card.rings && card.status === 'off' ? 'ui.ajji.ring_only' : `elder.${card.status}`)}</span>
            </span>
          </div>
          {card.mode !== 'phone' && card.status !== 'off' && <p className="sm" style={{ marginTop: 10 }}>{t('elder.no_phones')}</p>}
          {card.phone_masked && <p className="sm" style={{ marginTop: 6 }}>{card.phone_masked}</p>}
          {card.rings ? (
            // Always here: they have not said no, and a call needs no news.
            <Li icon={<I.call />} title={t('ui.ajji.ring', { name })} sub={t('ui.ajji.ring_hello')}
              testid="elder.play" onClick={play} />
          ) : card.status !== 'off' && (card.news_ready ? (
            <Li icon={<I.play />} title={t('elder.play')} testid="elder.play" onClick={play} />
          ) : (
            <p className="sm" data-testid="elder.nothing-new" style={{ marginTop: 10 }}>{t('elder.nothing_new')}</p>
          ))}
          {card.mode === 'phone' && !card.rings && card.status !== 'off' && (
            <p className="sm" data-testid="elder.not-listed" style={{ marginTop: 10 }}>{t('ui.ajji.not_listed')}</p>
          )}
          <p className="sm" role="status" data-testid="elder.calling">{!ring.open && ring.line(t, name)}</p>
          {card.wants_call && (
            <Li icon={<I.call />} title={t('elder.call_group')} sub={t('elder.wants_call', { name })}
              onClick={() => emit('open_call', { group_id: id })} />
          )}
          {removing ? (
            <Button variant="danger" style={{ marginTop: 12 }} onClick={() => void remove()}>{t('elder.remove_yes')}</Button>
          ) : (
            <Li icon={<I.x />} title={t('elder.remove', { name })} onClick={() => setRemoving(true)} />
          )}
        </section>
      </Scr>
      <Foot>
        <Button onClick={effect}>{t('ui.ajji.effect')}</Button>
      </Foot>
      {ring.open && <RingPopup ring={ring} name={name} />}
      {call?.mode === 'models' && <ModelsCall call={call} name={name} onClose={closed} />}
      {call && call.mode !== 'models' && <Handset call={call} name={name} onClose={closed} />}
    </>
  )
}
