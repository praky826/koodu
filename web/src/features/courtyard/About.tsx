/** /g/:id/about : what the group likes and a line about it. Asked once after a group is made. */
import { useEffect, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { api, ApiError } from '../../api'
import { useT } from '../../i18n'
import { useLoad } from '../../live'
import { Button, toast } from '../../ui'
import { Foot, Hd, Scr } from '../../ui/screen'

type Info = { about: string; interests: string[]; choices: string[] }
const MOST = 6

export function About() {
  const t = useT()
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const fresh = useSearchParams()[0].has('new')
  const { data, error } = useLoad<Info>(`/groups/${id}/about`)
  const [likes, setLikes] = useState<string[]>()
  const [about, setAbout] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    // Only the first answer fills the form, so that a later one never undoes typing.
    if (!data || likes) return
    setLikes(data.interests)
    setAbout(data.about)
  }, [data, likes])

  const leave = () => navigate(`/g/${id}`, { replace: true })
  const save = async () => {
    setBusy(true)
    try {
      await api('PUT', `/groups/${id}/about`, { about, interests: likes })
      if (!fresh) toast(t('courtyard.saved'))
      leave()
    } catch (problem) {
      toast(t((problem as ApiError).messageKey))
      setBusy(false)
    }
  }
  if (error) return <Hd title={t(error.messageKey)} back="/" />
  return (
    <>
      <Hd title={fresh ? '' : t('courtyard.about')} back={`/g/${id}`} />
      <Scr pad={`4px 20px ${fresh ? 210 : 140}px`}>
        <h1>{t('courtyard.likes_title')}</h1>
        <p style={{ margin: '8px 0 18px' }}>{t('courtyard.likes_hint')}</p>
        {!likes || !data ? (
          <div className="skel" style={{ minHeight: 260 }} aria-busy="true" />
        ) : (
          <>
            <div className="chips">
              {data.choices.map((key) => {
                const on = likes.includes(key)
                return (
                  <button key={key} type="button" className={`chip ${on ? 'on' : ''}`} aria-pressed={on}
                    disabled={!on && likes.length >= MOST}
                    onClick={() => setLikes(on ? likes.filter((k) => k !== key) : [...likes, key])}>
                    {t(`courtyard.like.${key}`)}
                  </button>
                )
              })}
            </div>
            <label style={{ marginTop: 26 }}>
              {t('courtyard.words')}
              <input type="text" value={about} maxLength={200} autoComplete="off" placeholder={t('courtyard.words_eg')}
                onChange={(event) => setAbout(event.target.value)} />
            </label>
          </>
        )}
      </Scr>
      <Foot>
        <Button disabled={busy || !likes} onClick={() => void save()}>{t('courtyard.save')}</Button>
        {fresh && <Button variant="quiet" onClick={leave}>{t('courtyard.skip')}</Button>}
      </Foot>
    </>
  )
}
