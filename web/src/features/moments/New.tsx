/** Share a photo: take it, then one page for words, your voice and who it is for. It is sent
 *  only by "Share", and can be taken back at once. */
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { api, type ApiError, type Group } from '../../api'
import { useT } from '../../i18n'
import { useLoad } from '../../live'
import { useTulsis } from '../../tulsi'
import { Button, toast } from '../../ui'
import { I } from '../../ui/icons'
import { Mini } from '../../ui/plant/stage'
import { fileName } from '../../ui/recorder'
import { Foot, Hd, Scr, useBack, useNewHeading } from '../../ui/screen'
import { useYardTime, YardBand } from '../../ui/Yard'
import { Capture } from './Capture'
import { Voice, type Said } from './Voice'

type Step = 'photo' | 'words' | 'done'
/** A print is never narrower than 4:5 nor wider than 4:3; a photo that is shows whole on a tap. */
const shape = (own: number) => Math.min(4 / 3, Math.max(4 / 5, own))

const newClientId = () =>
  crypto.randomUUID?.() ??
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('')

export function New() {
  const t = useT()
  const navigate = useNavigate()
  const from = (useLocation().state as { from?: string } | null)?.from
  const [query] = useSearchParams()
  const here = query.get('g') ?? undefined
  const { data: groups } = useLoad<Group[]>('/groups')
  const { data: plants } = useTulsis()
  const time = useYardTime()
  const goBack = useBack()

  const [step, setStep] = useState<Step>('photo')
  const [photo, setPhoto] = useState<Blob>()
  const [url, setUrl] = useState<string>()
  const [own, setOwn] = useState(4 / 5)
  const [whole, setWhole] = useState(false)
  const [sent, setSent] = useState<string>()
  const [said, setSaid] = useState<Said>()
  const [recording, setRecording] = useState(false)
  const [caption, setCaption] = useState('')
  const [touched, setTouched] = useState<string[]>()
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string>()
  // The same number for every try, so that trying again never shares it twice.
  const clientId = useRef(newClientId())
  const heading = useNewHeading(step)
  const places = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!photo) return
    const made = URL.createObjectURL(photo)
    setUrl(made)
    return () => URL.revokeObjectURL(made)
  }, [photo])

  // Only the courtyard they came from is chosen for them, or the only one there is.
  const first = groups?.length === 1 ? groups[0].id : groups?.find((g) => g.id === here)?.id
  const picked = touched ?? (first ? [first] : [])
  const names = groups?.filter((g) => picked.includes(g.id)).map((g) => g.name) ?? []

  const leave = () => goBack(from ?? (here ? `/g/${here}` : '/moments'))
  const tap = (id: string) => setTouched(picked.includes(id) ? picked.filter((one) => one !== id) : [...picked, id])
  const share = async () => {
    if (busy || !photo || !picked.length) return
    const words = caption.trim() || undefined
    setBusy(true)
    setProblem(undefined)
    const form = new FormData()
    form.append('client_id', clientId.current)
    picked.forEach((id) => form.append('group_ids', id))
    if (words) form.append('caption', words)
    form.append('image', photo, 'photo.jpg')
    if (said) {
      form.append('voice', said.blob, fileName(said.blob))
      form.append('voice_len', said.seconds.toFixed(1))
    }
    try {
      setSent((await api<{ id: string }>('POST', '/moments', form)).id)
      setStep('done')
    } catch (error) {
      setProblem(t((error as ApiError).messageKey))
    } finally {
      setBusy(false)
    }
  }

  /** Deleted for everyone; the photo, the words and the choice are still here to change. */
  const takeBack = async () => {
    if (busy) return
    setBusy(true)
    try {
      await api('DELETE', `/moments/${sent}`)
      clientId.current = newClientId()
      setStep('words')
      toast(t('moments.deleted'))
    } catch (error) {
      toast(t((error as ApiError).messageKey))
    } finally {
      setBusy(false)
    }
  }

  if (step === 'photo' || !photo)
    return (
      <Capture
        onClose={leave}
        onTaken={(taken) => {
          setPhoto(taken)
          setWhole(false)
          setStep('words')
        }}
      />
    )

  if (step === 'done') {
    const yard = picked.includes(here ?? '') ? here! : picked[0]
    const talk = from?.endsWith('/chat') ? 'chat' : from?.endsWith('/journal') ? 'journal' : undefined
    const see = (
      <Button variant={talk ? 'quiet' : 'primary'} data-testid="moments.see-yard" onClick={() => navigate(`/g/${yard}`, { replace: true, state: { contact: 'moment' } })}>
        {t('moments.see_plant')}
      </Button>
    )
    return (
      <div className="sent" data-testid="moments.done">
        <Scr top={0} pad="0">
          <YardBand plant={plants?.find((one) => one.group_id === yard)} mood={time} height="var(--band)" tall={190} at="31%" low={26} fade>
            <img className="print sent-print" style={{ aspectRatio: shape(own) }} src={url} alt={t('ui.review.alt')} />
          </YardBand>
          <div className="sent-words">
            <h1 ref={heading} tabIndex={-1}>{names.length === 1 ? t('moments.shared_one', { group: names[0] }) : t('moments.shared', { n: names.length })}</h1>
            <p>{t('moments.shared_help')}</p>
          </div>
        </Scr>
        <Foot
          more={
            <>
              {talk && see}
              <div className="pair">
                <Button variant="quiet" onClick={() => navigate('/moments', { replace: true })}>{t('moments.all')}</Button>
                <Button variant="quiet" disabled={busy} data-testid="moments.take-back" onClick={() => void takeBack()}>{t('moments.reply_undo')}</Button>
              </div>
            </>
          }
        >
          {/* Shared from the chat or from Around the courtyard: the way back to see it there. */}
          {talk ? (
            <Button data-testid={`moments.back-to-${talk}`} onClick={() => goBack(from!)}>
              {t(talk === 'chat' ? 'journal.back_to_chat' : 'journal.title')}
            </Button>
          ) : see}
        </Foot>
      </div>
    )
  }

  const cut = shape(own) !== own
  return (
    <>
      <Hd title={t('moments.your_photo')} back={() => setStep('photo')} />
      <Scr pad="12px 20px 12px">
        <div className="send-print" style={{ '--shape': shape(own) } as CSSProperties}>
          <button type="button" className="print" disabled={!cut} aria-pressed={cut ? whole : undefined} onClick={() => setWhole(!whole)}>
            <img className={whole ? 'whole' : ''} src={url} alt={t('ui.review.alt')} onLoad={(e) => setOwn(e.currentTarget.naturalWidth / e.currentTarget.naturalHeight || 1)} />
          </button>
          <button type="button" className="send-again" onClick={() => setStep('photo')}><I.cam />{t('moments.retake')}</button>
        </div>
        <h2 ref={heading} tabIndex={-1} className="send-head">{t('moments.add_voice')}</h2>
        <Voice said={said} onSaid={setSaid} onBusy={setRecording}>
          <input type="text" maxLength={120} value={caption} aria-label={t('moments.caption_hint')} placeholder={t('moments.caption_hint')} data-testid="moments.caption" onChange={(event) => setCaption(event.target.value)} />
        </Voice>
        {groups?.length === 0 ? (
          <div className="cd empty" style={{ marginTop: 24 }}>
            <p>{t('moments.no_group')}</p>
            <Button variant="ghost" style={{ marginTop: 14 }} onClick={() => navigate('/')}>{t('moments.go_home')}</Button>
          </div>
        ) : (
          <>
            <h2 className="send-head" id="send-who">{t('moments.pick')}</h2>
            <div ref={places} className="chips" role="group" aria-labelledby="send-who">
              {!groups && <div className="skel g" style={{ minHeight: 56 }} />}
              {groups?.map((g) => {
                const plant = plants?.find((one) => one.group_id === g.id)
                return (
                  <button key={g.id} type="button" className="chip send-yard" aria-pressed={picked.includes(g.id)} data-testid="photos.pick-group" onClick={() => tap(g.id)}>
                    <span>{g.name}</span>
                    {plant && <Mini plant={plant} w={34} h={42} bare />}
                  </button>
                )
              })}
            </div>
          </>
        )}
      </Scr>
      <Foot>
        {problem && <p className="error ct" role="alert">{problem}</p>}
        {names.length || !groups?.length ? (
          <Button disabled={recording || busy || !names.length} data-testid="moments.share" onClick={() => void share()}>
            {busy ? t('moments.sharing') : names.length > 1 ? t('moments.share', { n: names.length }) : names.length ? t('moments.share_one', { group: names[0] }) : t('moments.choose_first')}
          </Button>
        ) : (
          // Nothing is chosen for them; this only leads to where they choose.
          <Button variant="ghost" onClick={() => places.current?.querySelector('button')?.focus()}>{t('moments.choose_first')}</Button>
        )}
      </Foot>
    </>
  )
}
