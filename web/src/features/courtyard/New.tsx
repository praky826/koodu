/** /new: a new courtyard in three small steps. Nothing is made until the last one. */
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api, GROUP_TYPES, type ApiError, type Group, type GroupType } from '../../api'
import { useT } from '../../i18n'
import { Button, toast } from '../../ui'
import { I } from '../../ui/icons'
import { Foot, Hd, Scr } from '../../ui/screen'
import { LIKES } from './likes'

const ICON: Record<GroupType, (typeof I)[keyof typeof I]> = {
  family: I.heart, cousins: I.laugh, friends: I.users, college: I.book, club: I.cam, fitness: I.path, hobby: I.leaf, other: I.plus,
}
const MOST = 6

export function NewCourtyard() {
  const t = useT()
  const navigate = useNavigate()
  const [step, setStep] = useState<'type' | 'name' | 'likes'>('type')
  const [type, setType] = useState<GroupType>()
  const [name, setName] = useState('')
  const [likes, setLikes] = useState<string[]>([])
  const [busy, setBusy] = useState(false)

  const make = async () => {
    setBusy(true)
    try {
      const group = await api<Group>('POST', '/groups', { name: name.trim(), type })
      if (likes.length) await api('PUT', `/groups/${group.id}/about`, { about: '', interests: likes }).catch(() => {})
      navigate(`/g/${group.id}/choose?new`, { replace: true })
    } catch (problem) {
      toast(t((problem as ApiError).messageKey))
      setBusy(false)
    }
  }
  const of = (n: number) => <p className="sm">{t('courtyard.step', { n })}</p>

  if (step === 'type')
    return (
      <>
        <Hd title={t('courtyard.create')} back="/" />
        <Scr pad="6px 20px 40px">
          {of(1)}
          <h1 style={{ margin: '4px 0 18px' }}>{t('courtyard.kind')}</h1>
          <div className="kinds">
            {GROUP_TYPES.map((key) => {
              const Icon = ICON[key]
              return (
                <button key={key} type="button" className="big-choice" data-testid={`new.${key}`} onClick={() => { setType(key); setStep('name') }}>
                  <span className="tl"><Icon /></span>
                  <b>{t(`core.${key}`)}</b>
                </button>
              )
            })}
          </div>
        </Scr>
      </>
    )

  if (step === 'name') {
    const ideas = t(`courtyard.names_${type}`).split('|')
    return (
      <form onSubmit={(event) => { event.preventDefault(); if (name.trim()) setStep('likes') }}>
        <Hd title={t('courtyard.create')} back={() => setStep('type')} />
        <Scr pad="6px 20px 140px">
          {of(2)}
          <h1 style={{ margin: '4px 0 18px' }}>{t('courtyard.name')}</h1>
          <input type="text" value={name} required maxLength={40} autoComplete="off" autoFocus aria-label={t('courtyard.name')} data-testid="new.name"
            onChange={(event) => setName(event.target.value)} />
          <p style={{ margin: '20px 0 10px' }}>{t('courtyard.name_ideas')}</p>
          <div className="chips">
            {ideas.map((idea) => <button key={idea} type="button" className={`chip ${idea === name ? 'on' : ''}`} onClick={() => setName(idea)}>{idea}</button>)}
          </div>
        </Scr>
        <Foot><Button type="submit" disabled={!name.trim()}>{t('ui.common.continue')}</Button></Foot>
      </form>
    )
  }

  return (
    <>
      <Hd title={t('courtyard.create')} back={() => setStep('name')} />
      <Scr pad="6px 20px 140px">
        {of(3)}
        <h1 style={{ marginTop: 4 }}>{t('courtyard.likes_title')}</h1>
        <p style={{ margin: '8px 0 18px' }}>{t('courtyard.likes_new')}</p>
        <div className="chips">
          {LIKES.map((key) => {
            const on = likes.includes(key)
            return (
              <button key={key} type="button" className={`chip ${on ? 'on' : ''}`} aria-pressed={on} disabled={!on && likes.length >= MOST}
                onClick={() => setLikes(on ? likes.filter((k) => k !== key) : [...likes, key])}>
                {t(`courtyard.like.${key}`)}
              </button>
            )
          })}
        </div>
      </Scr>
      <Foot>
        <Button disabled={busy} data-testid="new.make" onClick={() => void make()}>{t(likes.length ? 'ui.common.continue' : 'courtyard.skip')}</Button>
      </Foot>
    </>
  )
}
