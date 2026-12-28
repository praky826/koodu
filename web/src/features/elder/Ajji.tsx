/**
 * /g/:id/ajji: the grandparent's latest message, what they hear, and what the group can do
 * about the calls. It never says how a call went.
 */
import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { api, ApiError, type GroupWithMembers } from '../../api'
import { useMe } from '../../auth'
import { getLang, useT } from '../../i18n'
import { SeeTranslation } from '../../i18n/SeeTranslation'
import { useLoad, useSync } from '../../live'
import { mark } from '../../tulsi'
import { Button, toast } from '../../ui'
import { I } from '../../ui/icons'
import { Av, Foot, Hd, Li, Scr } from '../../ui/screen'
import { useWordAudio, Words } from '../../ui/Words'
import { dropTel } from '../calls/kept'
import { RingElder } from '../calls/RingElder'
import { playChain, usePlayer } from '../memories/voice'
import { AddForm } from './AddForm'
import { Handset } from './Handset'
import { ModelsCall } from './ModelsCall'
import type { ElderCard, Play } from './types'

type Note = { id: string; kind: 'elder'; text: string; lang: string; sent_at: string; voice_url?: string }

/** The word for each time a call can be at; 18 is what a group gets without choosing. */
const HOURS: Record<number, string> = { 10: 'ui.ajji.ten_am', 18: 'ui.ajji.six_pm', 19: 'ui.ajji.seven_pm' }

/** A short sample call, in the languages it has been written in. Its English is in content/. */
const SAMPLE: { elder: boolean; key: string; said: Record<string, string> }[] = [
  { elder: false, key: 'ui.ajji.sample_hello', said: { kn: 'ನಮಸ್ಕಾರ. ಕುಟುಂಬದ ಸುದ್ದಿ ಹೇಳಲೇ?', ta: 'வணக்கம். குடும்பச் செய்தி சொல்லட்டுமா?', hi: 'नमस्ते। परिवार की ख़बर सुनाऊँ?' } },
  { elder: true, key: 'ui.ajji.sample_yes', said: { kn: 'ಹೇಳು, ಹೇಳು.', ta: 'சொல்லு, சொல்லு.', hi: 'सुनाओ, सुनाओ।' } },
  { elder: false, key: 'ui.ajji.sample_photo', said: { kn: 'ಅಮ್ಮ ಒಂದು ಫೋಟೋ ಹಂಚಿಕೊಂಡಿದ್ದಾರೆ.', ta: 'அம்மா ஒரு புகைப்படம் பகிர்ந்தார்.', hi: 'अम्मा ने एक फ़ोटो साझा की।' } },
  { elder: true, key: 'ui.ajji.sample_reply', said: { kn: 'ಸರಿಯಾಗಿ ಊಟ ಮಾಡಿ ಅಂತ ಹೇಳು.', ta: 'நேரத்துக்குச் சாப்பிடச் சொல்லு.', hi: 'कहना, खाना ठीक से खाएँ।' } },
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
  const [ringing, setRinging] = useState(false)
  const voice = useWordAudio('elder_note', snaps?.items.find((item) => item.kind === 'elder')?.id ?? '')
  const own = usePlayer()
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

  if (card.status === 'none')
    return (
      <>
        <Hd title={t('ui.ajji.add')} back={back} />
        <Scr pad="6px 20px 40px">
          <AddForm group={group} phones={card.mode === 'phone'} onSaved={() => void reload()} />
        </Scr>
      </>
    )

  const name = card.name
  const note = snaps?.items.find((item) => item.kind === 'elder')
  const time = t(HOURS[card.hour] ?? HOURS[18])

  const report = (problem: ApiError) => {
    if (problem.code !== 'nothing_new') toast(t(problem.messageKey))
    void reload()
  }
  const closed = () => {
    setCall(undefined)
    void reload()
  }
  const play = () => {
    if (busy) return
    setBusy(true)
    api<Play>('POST', `${path}/play`)
      .then(setCall, report)
      .finally(() => setBusy(false))
  }
  const remove = () =>
    api('DELETE', path).then(() => {
      dropTel(id)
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
        <div className="elder-top">
          <Av name={name} src={card.photo} size={84} />
          <div className="g">
            <h1>{name}</h1>
            {(card.mode === 'phone' || card.status === 'off') && <span className="mu sm">{t(`elder.${card.status}`)}</span>}
          </div>
        </div>
        {note ? (
          <>
            <p>{t('ui.ajji.message', { name, group: group.name })}</p>
            <p lang={note.lang} dir="auto" style={{ fontSize: 23, lineHeight: 1.5, color: 'var(--ink)', marginTop: 4 }}>
              “{note.text}”
            </p>
            {note.voice_url && (
              <Button data-testid="elder.voice" style={{ marginTop: 12 }}
                onClick={() => (own.playing ? own.stop() : own.play(note.id, (done) => playChain([note.voice_url!], done)))}>
                {own.playing ? <I.x /> : <I.play />}
                {own.playing ? t('ui.words.stop') : t('ui.ajji.own_voice', { name })}
              </Button>
            )}
            <div className="rw" style={{ marginTop: 10 }}>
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
          <div style={{ background: 'var(--soft)', borderRadius: 18, padding: '14px 16px', marginTop: 14 }}>
            <p style={{ color: 'var(--ink)' }}>{t('ui.ajji.call_back', { names: group.name })}</p>
            {card.asked_for_you && <p style={{ color: 'var(--ink)' }}>{t('elder.asked_you')}</p>}
            {card.call_time && <Words kind="call_time" id={id} text={card.call_time.text} lang={card.call_time.lang} />}
          </div>
        )}
        <div className="st" style={{ marginTop: 18 }}>
          <Button data-testid="elder.ring" onClick={() => setRinging(true)}><I.call />{t('calls.call_one', { name })}</Button>
          {card.status !== 'off' && (card.news_ready ? (
            <Button variant="ghost" data-testid="elder.play" disabled={busy} onClick={play}><I.play />{t('elder.play')}</Button>
          ) : (
            <p className="sm ct" data-testid="elder.nothing-new">{t('elder.nothing_new')}</p>
          ))}
        </div>

        <p className="sm" style={{ marginTop: 22 }}>{card.status === 'off' ? '' : card.mode === 'phone' ? t('ui.ajji.how', { time }) : t('elder.no_phones')}</p>
        <details className="more" style={{ marginBottom: 14 }}>
          <summary>{t('ui.ajji.hears', { name })}</summary>
        {SAMPLE.map((line) => {
          const english = t(line.key, { name: line.key === 'ui.ajji.sample_photo' ? 'Amma' : name })
          return (
            <div key={line.key} style={{ padding: '12px 0', borderBottom: '1px solid var(--line)' }}>
              <b className="sm" style={{ color: 'var(--go)' }}>{line.elder ? name : t('ui.common.koodu')}</b>
              {line.said[card.lang] ? (
                <>
                  <p lang={card.lang} style={{ color: 'var(--ink)', fontSize: 20 }}>{line.said[card.lang]}</p>
                  {card.lang !== getLang() && <p className="sm">{english}</p>}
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
          {card.phone_masked && <p className="sm" style={{ marginTop: 6 }}>{card.phone_masked}</p>}
          {removing ? (
            <Button variant="danger" style={{ marginTop: 12 }} onClick={() => void remove()}>{t('elder.remove_yes')}</Button>
          ) : (
            <Li icon={<I.x />} title={t('elder.remove', { name })} onClick={() => setRemoving(true)} />
          )}
        </section>
      </Scr>
      {ringing && <RingElder group={id} elder={card} onClose={() => setRinging(false)} />}
      {note && (
        <Foot>
          <Button variant="ghost" onClick={effect}>{t('ui.ajji.effect')}</Button>
        </Foot>
      )}
      {call?.mode === 'models' && <ModelsCall call={call} name={name} photo={card.photo} onClose={closed} />}
      {call && call.mode !== 'models' && <Handset call={call} name={name} photo={card.photo} onClose={closed} />}
    </>
  )
}
