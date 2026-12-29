/** /new: a new courtyard: its kind, then its name. Nothing is made until the name is given.
 *  Its plant (plant/Picker.tsx) and the invitation (Invite.tsx) are steps 3 and 4. */
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api, GROUP_TYPES, type ApiError, type Group, type GroupType } from '../../api'
import { useT } from '../../i18n'
import { Button, toast } from '../../ui'
import { I } from '../../ui/icons'
import { GROWN, type Species } from '../../ui/plant/species'
import { Mini } from '../../ui/plant/stage'
import { Foot, Hd, Scr, useNewHeading } from '../../ui/screen'
import { useYardTime, YardBand } from '../../ui/Yard'
import { Pictured } from '../../screens/Pictured'
import { Steps } from './Steps'
import './new.css'

const ICON: Record<GroupType, (typeof I)[keyof typeof I]> = {
  family: I.heart, cousins: I.laugh, friends: I.cup, college: I.book, club: I.users, fitness: I.path, hobby: I.leaf, other: I.plus,
}
/** The plant that suits it: RECOMMENDED in server/koodu/species.py. */
const PLANT: Record<GroupType, Species> = {
  family: 'tulsi', cousins: 'spider', friends: 'peperomia', college: 'pothos', club: 'prayer', fitness: 'hibiscus', hobby: 'prayer', other: 'hibiscus',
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
  const heading = useNewHeading(step)
  const mood = useYardTime()

  if (step === 'type')
    return (
      <>
        <Hd title={t('courtyard.create')} small={<Steps n={1} />} back="/" />
        <Scr pad="8px 20px 32px">
          <h1 ref={heading} tabIndex={-1} style={{ marginBottom: 20 }}>{t('courtyard.kind')}</h1>
          <div className="new-kinds">
            {GROUP_TYPES.map((key) => {
              const Icon = ICON[key]
              return (
                <button key={key} type="button" data-testid={`new.${key}`} onClick={() => { if (key !== type) setName(''); setType(key); setStep('name') }}>
                  <span className="new-plant"><Mini plant={{ species: PLANT[key], day: GROWN }} w={72} h={74} bare /></span>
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
      <Pictured form most={270} least={200} title={t('courtyard.create')} small={<Steps n={2} />} back={() => setStep('type')}
        picture={(height) => <YardBand className="entry-band" height={height} tall={122} low={30} mood={mood} plant={{ species: PLANT[type!], day: 1 }} board={name.trim() || ideas[0]} pale={!name.trim()} />}>
        <h1 ref={heading} tabIndex={-1} style={{ marginBottom: 16 }}>{t('courtyard.name')}</h1>
        <input type="text" value={name} required maxLength={40} autoComplete="off" enterKeyHint="next" aria-label={t('courtyard.name')} data-testid="new.name"
          onChange={(event) => setName(event.target.value)} />
        <p style={{ margin: '20px 0 12px' }}>{t('courtyard.name_ideas')}</p>
        <div className="chips">
          {ideas.map((idea) => <button key={idea} type="button" className="chip" aria-pressed={idea === name} onClick={() => setName(idea)}>{idea}</button>)}
        </div>
      </Pictured>
      <Foot><Button type="submit" data-testid="new.make" disabled={busy || !name.trim()}>{t('ui.common.continue')}</Button></Foot>
    </form>
  )
}
