/**
 * /setup: one question, after sign-up and nowhere else (R2): a name, typed or said, with a
 * photo if they like. It can be left out. What they enjoy is asked in the chat, when it helps.
 */
import { useEffect, useRef, useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { api, ApiError, type Group } from '../../api'
import { useMe } from '../../auth'
import { useT } from '../../i18n'
import { useHealth } from '../../i18n/server'
import { Button, toast } from '../../ui'
import { I } from '../../ui/icons'
import { usePhoto, useReloadPeople } from '../../ui/people'
import { Av, Foot, Hd, Scr } from '../../ui/screen'
import { TapToTalk } from '../../ui/TapToTalk'
import { Learning, ListenIn } from './voice'

export function Setup() {
  const t = useT()
  const me = useMe()
  const navigate = useNavigate()
  const health = useHealth()
  const [again] = useState(me.setup_done) // finished before this visit
  const [name, setName] = useState(me.name)
  const [busy, setBusy] = useState(false)

  // Someone who signed up from an invite link joins that group when this is done (R4).
  useEffect(() => {
    const token = sessionStorage.getItem('koodu_next')?.match(/^\/join\/([\w-]+)/)?.[1]
    if (token) sessionStorage.setItem('koodu_join', token)
  }, [])

  if (again) return <Navigate to="/" replace />

  const save = async (changes: Record<string, string | boolean>) => {
    setBusy(true)
    try {
      if (Object.keys(changes).length) await api('PATCH', '/me', changes)
      return true
    } catch (problem) {
      toast(t((problem as ApiError).messageKey))
      return false
    } finally {
      setBusy(false)
    }
  }

  const named = async () => {
    const said = name.trim()
    await finish(said ? { name: said } : {})
  }

  const finish = async (changes: Record<string, string>) => {
    if (!(await save({ ...changes, setup_done: true }))) return
    setBusy(true)
    const token = sessionStorage.getItem('koodu_join')
    let to = '/'
    if (token) {
      try {
        const joined = await api<Group>('POST', `/invites/${token}/accept`)
        to = `/g/${joined.id}` // what they came for
        sessionStorage.removeItem('koodu_join')
        if (sessionStorage.getItem('koodu_next')?.split('?')[0] === `/join/${token}`)
          sessionStorage.removeItem('koodu_next')
      } catch {
        // Both are kept: from Home the join screen tries again, or says what is wrong.
      }
    }
    navigate(to)
  }

  return (
    <>
      <Hd title="" back={() => navigate('/language', { state: { from: '/setup' } })} />
      <Scr pad="0 20px 24px" className="setup">
        <div className="setup-name">
          <Face name={name.trim()} />
          <h1 data-testid="setup.question">{t('ui.name.title')}</h1>
          <input type="text" value={name} maxLength={40} autoComplete="off" autoFocus enterKeyHint="done" data-testid="setup.answer"
            aria-label={t('ui.name.label')} aria-describedby="setup-who" placeholder={t('ui.name.label')}
            onChange={(event) => setName(event.target.value)} onKeyDown={(event) => event.key === 'Enter' && !event.nativeEvent.isComposing && void named()} />
          <p id="setup-who" className="sm">{t('you.photo_optional')}</p>
          <TapToTalk label={t('ui.name.say')} onText={(text) => {
            // Speech is written down as a sentence: "Lakshmi."
            const heard = text.trim().replace(/[\s.,!?।॥۔…]+$/, '').slice(0, 40)
            setName(heard)
            // While speech is faked, say that this is a sample.
            if (health?.ai === 'fake') toast(t('ui.name.heard', { name: heard }))
          }} />
          <Learning lang={me.lang} />
          <ListenIn me={me} />
        </div>
      </Scr>
      <Foot>
        <Button data-testid="setup.send" disabled={busy} onClick={() => void named()}>
          {t('ui.common.continue')}
        </Button>
      </Foot>
    </>
  )
}

/** Your photo, if you like: until there is one, the letters of the name as it is typed. */
function Face({ name }: { name: string }) {
  const t = useT()
  const me = useMe()
  const reload = useReloadPeople()
  const photo = usePhoto(me.id)
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const put = async (file?: File) => {
    if (!file) return
    setBusy(true)
    const form = new FormData()
    form.append('image', file)
    await api('PUT', '/me/photo', form).catch(() => toast(t('you.photo_bad')))
    await reload()
    setBusy(false)
  }
  return (
    <button type="button" className="you-photo" aria-label={`${t('you.photo_change')}. ${t('you.photo_optional')}`} aria-busy={busy} data-testid="you.photo" onClick={() => input.current!.click()}>
      {photo || name ? <Av name={name || me.handle} src={photo ?? undefined} size={128} /> : <span className="av nobody"><I.you /></span>}
      <span><I.cam /></span>
      <input ref={input} type="file" accept="image/*" hidden onClick={(event) => event.stopPropagation()} onChange={(event) => { void put(event.target.files?.[0]); event.target.value = '' }} />
    </button>
  )
}
