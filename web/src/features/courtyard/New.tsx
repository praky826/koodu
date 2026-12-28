/** /new: a new courtyard in two small steps. Nothing is made until the last one. */
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api, GROUP_TYPES, type ApiError, type Group, type GroupType } from '../../api'
import { useT } from '../../i18n'
import { Button, toast } from '../../ui'
import { I } from '../../ui/icons'
import { Foot, Hd, Scr } from '../../ui/screen'

const ICON: Record<GroupType, (typeof I)[keyof typeof I]> = {
  family: I.heart, cousins: I.laugh, friends: I.users, college: I.book, club: I.cam, fitness: I.path, hobby: I.leaf, other: I.plus,
}
export function NewCourtyard() {
  const t = useT()
  const navigate = useNavigate()
  const [step, setStep] = useState<'type' | 'name'>('type')
  const [type, setType] = useState<GroupType>()
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)

  const make = async () => {
    setBusy(true)
    try {
      const group = await api<Group>('POST', '/groups', { name: name.trim(), type })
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
        <Scr pad="0 18px 40px">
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

  const ideas = t(`courtyard.names_${type}`).split('|')
  return (
    <form onSubmit={(event) => { event.preventDefault(); if (name.trim()) void make() }}>
      <Hd title={t('courtyard.create')} back={() => setStep('type')} />
      <Scr pad="0 18px 140px">
        {of(2)}
        <h1 style={{ margin: '4px 0 18px' }}>{t('courtyard.name')}</h1>
        <input type="text" value={name} required maxLength={40} autoComplete="off" autoFocus aria-label={t('courtyard.name')} data-testid="new.name"
          onChange={(event) => setName(event.target.value)} />
        <p style={{ margin: '20px 0 10px' }}>{t('courtyard.name_ideas')}</p>
        <div className="chips">
          {ideas.map((idea) => <button key={idea} type="button" className={`chip ${idea === name ? 'on' : ''}`} onClick={() => setName(idea)}>{idea}</button>)}
        </div>
      </Scr>
      <Foot><Button type="submit" data-testid="new.make" disabled={busy || !name.trim()}>{t('ui.common.continue')}</Button></Foot>
    </form>
  )
}
