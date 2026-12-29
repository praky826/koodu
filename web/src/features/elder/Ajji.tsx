/**
 * /g/:id/ajji: the grandparent's latest message, what they hear, and what the group can do
 * about the calls. It never says how a call went.
 */
import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { api, ApiError, type GroupWithMembers } from '../../api'
import { useMe } from '../../auth'
import { getLang, useT } from '../../i18n'
import { languageName } from '../../i18n/server'
import { useLoad, useSync } from '../../live'
import { mark } from '../../tulsi'
import { Button, Sheet, toast } from '../../ui'
import { I } from '../../ui/icons'
import { Av, Hd, Scr, Wait } from '../../ui/screen'
import { Words } from '../../ui/Words'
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
  const groups = useLoad<GroupWithMembers>(`/groups/${id}`)
  const { data: group } = groups
  const cards = useLoad<ElderCard>(path, ['elder', 'snaps', 'plant'])
  const { data: card, reload } = cards
  const { data: snaps } = useLoad<{ items: ({ kind: string } & Omit<Note, 'kind'>)[] }>(`/groups/${id}/snaps`, ['elder', 'snaps'])
  const [removing, setRemoving] = useState(false)
  const [call, setCall] = useState<Play>()
  const [busy, setBusy] = useState(false)
  const [ringing, setRinging] = useState(false)
  const own = usePlayer()
  const back = `/g/${id}`

  if (!group || !card)
    return <><Hd title={t('calls.elder')} back={back} /><Scr><Wait load={group ? cards : groups} heights={[120, 220, 60]} /></Scr></>

  if (card.status === 'none')
    return (
      <>
        <Hd title={t('ui.ajji.add')} back={back} />
        <AddForm group={group} phones={card.mode === 'phone'} onSaved={() => void reload()} />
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
  const day = (when: string | number) => new Date(when).toLocaleDateString('en-CA', { timeZone: me.tz })
  const key = `koodu_elder_heard_${note?.id}`
  const fresh = !!note && day(note.sent_at) === day(now ?? Date.now()) && !localStorage.getItem(key)
  const effect = () => {
    localStorage.setItem(key, '1')
    mark(id, 'elder', now)
    navigate(back, { state: { contact: 'elder' } })
  }

  return (
    <>
      <Hd title="" back={back} />
      <Scr top={46} pad="8px 20px 32px">
        <div className="elder-top">
          <Av name={name} src={card.photo} size={104} />
          <h1>{name}</h1>
          <span className="mu sm">{t('ui.people.elder', { time, lang: languageName(card.lang) })}</span>
          {(card.mode === 'phone' || card.status === 'off') && <span className="mu sm">{t(`elder.${card.status}`)}</span>}
        </div>
        {/* Their words, as a letter. */}
        <section className="cd elder-letter">
          {note ? (
            <>
              <p className="sm">{t('ui.ajji.message', { name, group: group.name })}</p>
              <Words kind="elder_note" id={note.id} text={`“${note.text}”`} lang={note.lang} className="lead" />
              {note.voice_url && (
                <Button variant="ghost" data-testid="elder.voice"
                  onClick={() => (own.playing ? own.stop() : own.play(note.id, (done) => playChain([note.voice_url!], done)))}>
                  {own.playing ? <I.x /> : <I.play />}
                  {own.playing ? t('ui.words.stop') : t('ui.ajji.own_voice', { name })}
                </Button>
              )}
            </>
          ) : (
            snaps && <p>{t('ui.ajji.none', { name })}</p>
          )}
          {card.wants_call && (
            <div className="elder-wants">
              <h2>{t('elder.wants_call', { name })}</h2>
              {card.asked_for_you && <p>{t('elder.asked_you')}</p>}
              {card.call_time && <Words kind="call_time" id={id} text={`“${card.call_time.text}”`} lang={card.call_time.lang} className="lead" />}
            </div>
          )}
          <Button variant="call" data-testid="elder.ring" onClick={() => setRinging(true)}><I.call />{t('calls.call_one', { name })}</Button>
        </section>
        {fresh && <Button variant="quiet" style={{ marginTop: 8 }} onClick={effect}><I.leaf />{t('ui.ajji.effect')}</Button>}

        <div style={{ marginTop: 24 }}>
          {card.status !== 'off' && (card.news_ready ? (
            <Button variant="ghost" data-testid="elder.play" disabled={busy} onClick={play}><I.play />{t('elder.play')}</Button>
          ) : (
            <p className="sm ct" data-testid="elder.nothing-new">{t('elder.nothing_new')}</p>
          ))}
          {card.status !== 'off' && <p className="sm ct" style={{ marginTop: 12 }}>{card.mode === 'phone' ? t('ui.ajji.how', { time }) : t('elder.no_phones')}</p>}
        </div>

        <details className="list drawer" style={{ marginTop: 28 }}>
          <summary className="li"><I.snd /><b className="g">{t('ui.ajji.hears', { name })}</b></summary>
          {SAMPLE.map((line) => {
            const english = t(line.key, { name: line.key === 'ui.ajji.sample_photo' ? 'Amma' : name })
            const theirs = line.said[card.lang]
            return (
              <div key={line.key} className="li">
                <span className="g">
                  <b className="mu">{line.elder ? name : t('ui.common.koodu')}</b>
                  <span className="read" lang={theirs ? card.lang : undefined}>{theirs ?? english}</span>
                  {theirs && card.lang !== getLang() && <span className="mu sm" style={{ display: 'block' }}>{english}</span>}
                </span>
              </div>
            )
          })}
        </details>
        <p className="sm" style={{ marginTop: 16 }}>{t('ui.ajji.private')}</p>
        <section data-testid="elder.card" style={{ marginTop: 24, textAlign: 'center' }}>
          {card.phone_masked && <p className="sm">{card.phone_masked}</p>}
          <Button variant="quiet" className="leave" onClick={() => setRemoving(true)}>{t('elder.remove', { name })}</Button>
        </section>
      </Scr>
      {removing && (
        <Sheet title={t('elder.remove', { name })} onClose={() => setRemoving(false)}
          foot={<Button variant="danger" onClick={() => void remove()}>{t('elder.remove_yes')}</Button>}>
          <Av name={name} src={card.photo} size={72} />
        </Sheet>
      )}
      {ringing && <RingElder group={id} elder={card} onClose={() => setRinging(false)} />}
      {call?.mode === 'models' && <ModelsCall call={call} name={name} onClose={closed} />}
      {call && call.mode !== 'models' && <Handset call={call} name={name} onClose={closed} />}
    </>
  )
}
