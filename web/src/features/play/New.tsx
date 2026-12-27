/** Choose an old photo, say what was happening, share it. Nothing leaves before "share". */
import { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { api, ApiError, type Group } from '../../api'
import { emit } from '../../bus'
import { useT } from '../../i18n'
import { useLoad } from '../../live'
import { I } from '../../ui/icons'
import { Foot, Hd, Scr } from '../../ui/screen'
import type { Play } from './types'

export function New() {
  const t = useT()
  const navigate = useNavigate()
  const asked = useSearchParams()[0].get('g') ?? ''
  const { data: groups } = useLoad<Group[]>('/groups')
  const [chosen, setChosen] = useState('')
  const g = chosen || asked || (groups?.length === 1 ? groups[0].id : '')
  const group = groups?.find((one) => one.id === g)
  const [file, setFile] = useState<File>()
  const [url, setUrl] = useState('')
  const [answer, setAnswer] = useState('')
  const [story, setStory] = useState('')
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!file) return
    const made = URL.createObjectURL(file)
    setUrl(made)
    return () => URL.revokeObjectURL(made)
  }, [file])

  const share = async () => {
    if (!file || !answer.trim() || !g || busy) return
    setBusy(true)
    setProblem('')
    const form = new FormData()
    form.append('g', g)
    form.append('image', file)
    form.append('answer', answer.trim())
    form.append('story', story.trim())
    try {
      const play = await api<Play>('POST', '/games', form)
      if (play.clue_count) emit('contact', { group_id: g, kind: 'game' })
      navigate(`/play/${play.id}`, { replace: true })
    } catch (error) {
      setProblem(t(error instanceof ApiError && error.status === 400 ? 'play.bad_photo' : 'play.failed'))
      setBusy(false)
    }
  }

  return (
    <>
      <Hd title={t('play.title')} back={asked ? `/play?g=${asked}` : '/'} />
      <Scr pad="0 18px 140px">
        <input ref={input} type="file" accept="image/*" hidden data-testid="play.file" onChange={(e) => {
          const next = e.target.files?.[0]
          if (next) setFile(next)
          setProblem('')
        }} />
        {file && url ? (
          <>
            <div className="play-photo">
              <img src={url} alt={t('play.photo_alt')} onError={() => {
                setFile(undefined)
                setProblem(t('play.bad_photo'))
              }} />
            </div>
            <button type="button" className="bt b3" disabled={busy} onClick={() => input.current?.click()}>
              {t('play.pick_other')}
            </button>
          </>
        ) : (
          <>
            <h1>{t('play.step_photo')}</h1>
            <p style={{ margin: '8px 0 18px' }}>{t('play.step_photo_text')}</p>
            <button type="button" className="play-pick" onClick={() => input.current?.click()}>
              <I.pic />
              <b>{t('play.pick')}</b>
            </button>
          </>
        )}
        {problem && <p className="error" role="alert" style={{ marginTop: 12 }}>{problem}</p>}
        <div className="cd rw" style={{ marginTop: 14 }}>
          <span className="tl">
            <I.shield />
          </span>
          <p className="g sm">{t('play.privacy')}</p>
        </div>
        {file && (
          <div className="stack" style={{ marginTop: 22, gap: 18 }}>
            {!asked && groups && groups.length > 1 && (
              <div className="chips">
                {groups.map((one) => (
                  <button key={one.id} type="button" className={`chip ${one.id === g ? 'on' : ''}`} aria-pressed={one.id === g} onClick={() => setChosen(one.id)}>
                    {one.name}
                  </button>
                ))}
              </div>
            )}
            <label>
              <h2>{t('play.answer')}</h2>
              <input type="text" maxLength={120} value={answer} placeholder={t('play.answer_hint')} onChange={(e) => setAnswer(e.target.value)} />
              <span className="mu sm" style={{ fontWeight: 500 }}>{t('play.answer_text')}</span>
            </label>
            <label>
              {t('play.story')}
              <textarea rows={4} maxLength={600} value={story} placeholder={t('play.story_hint')} onChange={(e) => setStory(e.target.value)} />
            </label>
          </div>
        )}
      </Scr>
      {file && (
        <Foot>
          {group && <p className="ct sm" style={{ marginBottom: 8 }}>{t('play.for', { group: group.name })}</p>}
          <button type="button" className="bt b1" disabled={busy || !answer.trim() || !g} onClick={() => void share()}>
            {t(busy ? 'play.sharing' : 'play.share')}
          </button>
        </Foot>
      )}
    </>
  )
}
