/** Who someone is to you: asked in family courtyards only, and seen by nobody else. */
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api, type ApiError, type GroupWithMembers, type Person } from '../../api'
import { useMe } from '../../auth'
import { useT } from '../../i18n'
import { Button, Sheet, toast } from '../../ui'
import { useReloadPeople } from '../../ui/people'
import { Av } from '../../ui/screen'
import { choices, OTHER, ROWS, wordsFor } from './relations'

export function useKinLabel() {
  const t = useT()
  return (kin?: string | null) => (kin && kin !== OTHER ? t(`courtyard.kin.${kin}`) : '')
}

export function KinForm({ person, onSaved }: { person: Person; onSaved: () => void }) {
  const t = useT()
  const me = useMe()
  const reload = useReloadPeople()
  const [kin, setKin] = useState(person.kin ?? '')
  const [word, setWord] = useState(person.called ?? '')
  const [busy, setBusy] = useState(false)
  const name = (key: string) => t(`courtyard.kin.${key}`)
  const ideas = wordsFor(kin, name, me.voice_lang)
  const save = async () => {
    setBusy(true)
    try {
      await api('PUT', `/people/${person.id}/called`, { word, kin })
      void reload()
      onSaved()
    } catch (problem) {
      toast(t((problem as ApiError).messageKey))
      setBusy(false)
    }
  }
  const chip = (key: string) => (
    <button key={key} type="button" className={`chip ${kin === key ? 'on' : ''}`} aria-pressed={kin === key} data-testid={`kin.${key}`} onClick={() => setKin(kin === key ? '' : key)}>
      {name(key)}
    </button>
  )
  return (
    <form className="kin-form" onSubmit={(event) => { event.preventDefault(); void save() }}>
      <div className="rw">
        <Av id={person.id} name={person.name} size={52} />
        <span className="g"><b>{person.name}</b><span className="mu sm">{t('courtyard.called_text')}</span></span>
      </div>
      {ROWS.map((row) => <div key={row.gen} className="chips">{choices(row.kins, name, kin).map(chip)}</div>)}
      <div className="chips">{chip(OTHER)}</div>
      <label>{t('courtyard.called')}
        <input type="text" value={word} maxLength={30} autoComplete="off" placeholder={person.name} data-testid="people.called" onChange={(event) => setWord(event.target.value)} />
      </label>
      {ideas.length > 0 && <div className="chips">{ideas.map((one) => <button key={one} type="button" className={`chip ${word === one ? 'on' : ''}`} aria-pressed={word === one} data-testid="kin.word" onClick={() => setWord(word === one ? '' : one)}>{one}</button>)}</div>}
      <Button type="submit" disabled={busy} data-testid="kin.save">{t('courtyard.save')}</Button>
    </form>
  )
}

export function KinSheet({ person, onClose, onSaved }: { person: Person; onClose: () => void; onSaved?: () => void }) {
  const t = useT()
  return (
    <Sheet x title={t('courtyard.kin_title', { name: person.name })} onClose={onClose}>
      <KinForm person={person} onSaved={() => { onSaved?.(); onClose() }} />
    </Sheet>
  )
}

/** In the courtyard: one person at a time whom you have not been asked about yet. */
export function KinCard({ group, reload }: { group: GroupWithMembers; reload: () => Promise<unknown> }) {
  const t = useT()
  const me = useMe()
  const navigate = useNavigate()
  const [open, setOpen] = useState<Person>()
  const [gone, setGone] = useState<string[]>([])
  const left = group.type === 'family' ? group.members.filter((p) => p.id !== me.id && p.kin == null && !p.called && !gone.includes(p.id)) : []
  const one = left[0]
  const skip = async () => {
    setGone((all) => [...all, one.id])
    try {
      await api('PUT', `/people/${one.id}/called`, { word: '', kin: '' })
    } catch (problem) {
      toast(t((problem as ApiError).messageKey))
    }
  }
  return (
    <>
      {one && (
        <div className="cd" data-testid="kin.card">
          <div className="rw">
            <Av id={one.id} name={one.name} />
            <span className="g"><b>{t('courtyard.kin_title', { name: one.name })}</b><span className="mu sm">{t('courtyard.kin_text')}</span></span>
          </div>
          <div className="two" style={{ marginTop: 12 }}>
            <Button variant="ghost" data-testid="kin.choose" onClick={() => setOpen(one)}>{t('courtyard.kin_choose')}</Button>
            <Button variant="quiet" data-testid="kin.skip" onClick={() => void skip()}>{t('courtyard.skip')}</Button>
          </div>
          {left.length > 2 && <button type="button" className="kin-all" onClick={() => navigate(`/map?g=${group.id}`)}>{t('courtyard.kin_all')}</button>}
        </div>
      )}
      {open && <KinSheet person={open} onClose={() => setOpen(undefined)} onSaved={() => void reload()} />}
    </>
  )
}
