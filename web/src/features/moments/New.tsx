/** Take a moment: photo, a few words, who it is for. It is sent only by "Share". */
import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { api, type ApiError, type Group } from '../../api'
import { useT } from '../../i18n'
import { useLoad } from '../../live'
import { Button } from '../../ui'
import { I } from '../../ui/icons'
import { fileName } from '../../ui/recorder'
import { Foot, Hd, Op, Scr } from '../../ui/screen'
import { Capture } from './Capture'
import { Voice, type Said } from './Voice'

type Step = 'photo' | 'words' | 'who' | 'done'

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

  const [step, setStep] = useState<Step>('photo')
  const [photo, setPhoto] = useState<Blob>()
  const [url, setUrl] = useState<string>()
  const [said, setSaid] = useState<Said>()
  const [recording, setRecording] = useState(false)
  const [caption, setCaption] = useState('')
  const [touched, setTouched] = useState<string[]>()
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string>()
  // The same number for every try, so that trying again never shares it twice.
  const clientId = useRef(newClientId())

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

  const leave = () => navigate(from ?? (here ? `/g/${here}` : '/moments'))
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
      await api('POST', '/moments', form)
      setStep('done')
    } catch (error) {
      setProblem(t((error as ApiError).messageKey))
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
          setStep('words')
        }}
      />
    )

  if (step === 'done')
    return (
      <div className="abs ct" style={{ left: 24, right: 24, top: '14%' }} data-testid="moments.done">
        <img className="moments-print pop" src={url} alt="" />
        <h1 className="in" style={{ marginTop: 30 }}>
          {names.length === 1 ? t('moments.shared_one', { group: names[0] }) : t('moments.shared', { n: names.length })}
        </h1>
        <p style={{ margin: '10px 0 26px' }}>{t('moments.shared_help')}</p>
        {/* Posted from Around the courtyard: the way back to see it there. */}
        {from?.endsWith('/chat') && (
          <Button data-testid="moments.back-to-chat" onClick={() => navigate(from, { replace: true })}>
            {t('journal.back_to_chat')}
          </Button>
        )}
        {from?.endsWith('/journal') && (
          <Button data-testid="moments.back-to-journal" onClick={() => navigate(from, { replace: true })}>
            <I.chat />
            {t('journal.title')}
          </Button>
        )}
        <Button variant={from?.endsWith('/journal') || from?.endsWith('/chat') ? 'quiet' : undefined} onClick={() => navigate(`/g/${picked.includes(here ?? '') ? here : picked[0]}`, { replace: true, state: { contact: 'moment' } })}>
          <I.leaf />
          {t('moments.see_plant')}
        </Button>
        <Button variant="quiet" onClick={() => navigate('/moments', { replace: true })}>
          {t('moments.all')}
        </Button>
      </div>
    )

  if (step === 'words')
    return (
      <>
        <Hd title={t('moments.your_photo')} back={() => setStep('photo')} />
        <Scr pad="0 20px 170px" className="st">
          <img className="moments-preview" src={url} alt={t('ui.review.alt')} />
          <button type="button" className="chip" style={{ margin: '10px 0 16px' }} onClick={() => setStep('photo')}>
            <I.cam />
            {t('moments.retake')}
          </button>
          <Voice said={said} onSaid={setSaid} onBusy={setRecording} />
          <label style={{ marginTop: 16 }}>
            {t('moments.caption')}
            <input type="text" maxLength={120} value={caption} placeholder={t('moments.caption_hint')} onChange={(event) => setCaption(event.target.value)} />
          </label>
          <p className="sm" style={{ marginTop: 8 }}>
            {t('moments.words_optional')}
          </p>
        </Scr>
        <Foot>
          {problem && <p className="error ct" role="alert" style={{ marginBottom: 8 }}>{problem}</p>}
          {/* From a courtyard it goes there at once; who else may see it is a choice, not a step. */}
          {here && !touched && names.length === 1 ? (
            <>
              <Button disabled={recording || busy} data-testid="moments.share" onClick={() => void share()}>
                {busy ? t('moments.sharing') : t('moments.share_one', { group: names[0] })}
              </Button>
              {groups!.length > 1 && <Button variant="quiet" disabled={recording || busy} data-testid="moments.others" onClick={() => setStep('who')}>{t('moments.others')}</Button>}
            </>
          ) : (
            <Button disabled={recording} data-testid="moments.next" onClick={() => setStep('who')}>{t('moments.next')}</Button>
          )}
        </Foot>
      </>
    )

  return (
    <>
      <Hd title={t('moments.who')} back={() => setStep('words')} />
      <Scr pad="0 20px 170px">
        <div className="rw" style={{ marginBottom: 18 }}>
          <img className="moments-thumb" src={url} alt={t('ui.review.alt')} />
          <p className="g">{caption.trim() || t(said ? 'moments.with_voice' : 'moments.just_photo')}</p>
        </div>
        <h2>{t('moments.pick')}</h2>
        <div className="st" style={{ marginTop: 12 }}>
          {!groups && <div className="skel" />}
          {groups?.map((g) => (
            <Op key={g.id} on={picked.includes(g.id)} testid="photos.pick-group" onClick={() => tap(g.id)}>
              {g.name}
            </Op>
          ))}
          {groups?.length === 0 && (
            <div className="cd empty">
              <p>{t('moments.no_group')}</p>
              <Button variant="ghost" style={{ marginTop: 14 }} onClick={() => navigate('/')}>
                {t('moments.go_home')}
              </Button>
            </div>
          )}
        </div>
      </Scr>
      <Foot>
        {problem && (
          <p className="error ct" role="alert" style={{ marginBottom: 8 }}>
            {problem}
          </p>
        )}
        <Button disabled={busy || !picked.length} data-testid="moments.share" onClick={() => void share()}>
          {busy
            ? t('moments.sharing')
            : !names.length
              ? t('moments.choose_first')
              : names.length === 1
                ? t('moments.share_one', { group: names[0] })
                : t('moments.share', { n: names.length })}
        </Button>
      </Foot>
    </>
  )
}
