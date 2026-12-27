/** My groups. */
import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api, ApiError, type Group } from '../api'
import { Slot } from '../features'
import { useT } from '../i18n'
import { useLoad } from '../live'
import { Button, Header, Sheet, toast } from '../ui'
import { kindOf, stageKey } from '../ui/plant/kind'
import { Tabs } from './Tabs'

export function Home() {
  const t = useT()
  const navigate = useNavigate()
  const { data: groups } = useLoad<Group[]>('/groups', ['plant', 'call', 'call_end', 'wrapped'])
  const [sheet, setSheet] = useState<'new' | 'join' | null>(null)
  const [error, setError] = useState('')

  const close = () => {
    setSheet(null)
    setError('')
  }

  const create = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    try {
      const group = await api<Group>('POST', '/groups', {
        name: form.get('name'),
        type: form.get('type'),
      })
      navigate(`/g/${group.id}`)
    } catch (problem) {
      toast(t((problem as ApiError).messageKey))
    }
  }

  const join = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const link = String(new FormData(event.currentTarget).get('link')).trim()
    const token = link.replace(/\/+$/, '').match(/\/join\/([\w-]+)$/)?.[1]
    if (token) navigate(`/join/${token}`)
    else setError('errors.invite')
  }

  return (
    <>
      <Header title={t('core.groups')}>
        <Link to="/settings" className="round" aria-label={t('core.settings')}>
          <span aria-hidden="true">⚙</span>
        </Link>
      </Header>
      <Tabs />
      <ul className="list">
        {groups?.map((group) => (
          <li key={group.id}>
            <Link to={`/g/${group.id}`} className="card row" data-testid="core.group">
              <Slot name="home" group={group} />
              <span className="grow">
                <b>{group.name}</b>
                <span data-testid="core.count">{t('core.people', { n: group.count })}</span>
                <span>{t(stageKey(kindOf(group), group.stage))}</span>
              </span>
              <span aria-hidden="true" className="flip">›</span>
            </Link>
          </li>
        ))}
      </ul>
      <Button onClick={() => setSheet('new')}>{t('core.new_group')}</Button>
      <Button variant="ghost" onClick={() => setSheet('join')}>{t('core.join_link')}</Button>

      {sheet === 'new' && (
        <Sheet title={t('core.new_group')} onClose={close}>
          <form onSubmit={create} className="stack">
            <label>
              {t('core.group_name')}
              <input name="name" required maxLength={40} autoComplete="off" />
            </label>
            <fieldset>
              {(['family', 'friends'] as const).map((type, n) => (
                <label key={type} className="tick">
                  <input type="radio" name="type" value={type} defaultChecked={n === 0} />
                  <span>{t(`core.${type}`)}</span>
                </label>
              ))}
            </fieldset>
            <button type="submit" className="btn btn-primary">{t('core.create')}</button>
          </form>
        </Sheet>
      )}
      {sheet === 'join' && (
        <Sheet title={t('core.join_link')} onClose={close}>
          <form onSubmit={join} className="stack">
            <label>
              {t('core.paste_link')}
              <input name="link" required autoComplete="off" autoCapitalize="none" />
            </label>
            {error && <p role="alert" className="error">{t(error)}</p>}
            <button type="submit" className="btn btn-primary">{t('core.join')}</button>
          </form>
        </Sheet>
      )}
    </>
  )
}
