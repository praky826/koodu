/** The grandparent's card on the group screen. It never says how a call went. */
import { useState } from 'react'
import { api, ApiError, type Group } from '../../api'
import { emit } from '../../bus'
import { useT } from '../../i18n'
import { useLoad } from '../../live'
import { Button, toast } from '../../ui'
import { AddForm } from './AddForm'
import { Handset } from './Handset'
import type { ElderCard, Play } from './types'

export function Tile({ group }: { group: Group }) {
  const t = useT()
  const path = `/groups/${group.id}/elder`
  const { data: card, reload } = useLoad<ElderCard>(path, ['elder', 'snaps', 'plant'])
  const [adding, setAdding] = useState(false)
  const [removing, setRemoving] = useState(false)
  const [call, setCall] = useState<Play>()
  const [busy, setBusy] = useState(false)

  const report = (problem: ApiError) => {
    if (problem.code !== 'nothing_new') toast(t(problem.messageKey))
    void reload()
  }
  const play = () => {
    setBusy(true)
    api<Play>('POST', `${path}/play`)
      .then(setCall, report)
      .finally(() => setBusy(false))
  }
  const remove = () =>
    api('DELETE', path).then(() => {
      setRemoving(false)
      void reload()
    }, report)

  if (!card) return null
  // Only a family adds one. A friends group that already had one keeps it until it is removed.
  if (card.status === 'none' && group.type !== 'family') return null
  if (card.status === 'none')
    return (
      <>
        <button type="button" className="tile" data-testid="elder.add" onClick={() => setAdding(true)}>
          <span className="elder-mark" aria-hidden="true">👵</span>
          <span>{t('elder.add')}</span>
        </button>
        {adding && <AddForm group={group} onClose={() => { setAdding(false); void reload() }} />}
      </>
    )

  return (
    <section className="card stack" data-testid="elder.card">
      <h2 className="elder-name"><span aria-hidden="true">👵 </span>{card.name}</h2>
      <p className="hint">{t(`elder.${card.status}`)}</p>
      {card.mode !== 'phone' && card.status !== 'off' && <p>{t('elder.no_phones')}</p>}
      {card.phone_masked && <p className="hint">{card.phone_masked}</p>}
      {card.wants_call && (
        <>
          <p><b>{t('elder.wants_call', { name: card.name })}</b></p>
          <Button variant="cta" onClick={() => emit('open_call', { group_id: group.id })}>{t('elder.call_group')}</Button>
        </>
      )}
      {card.status !== 'off' && (card.news_ready ? (
        <Button data-testid="elder.play" disabled={busy} onClick={play}>{t('elder.play')}</Button>
      ) : (
        <p data-testid="elder.nothing-new">{t('elder.nothing_new')}</p>
      ))}
      {removing ? (
        <Button variant="cta" onClick={remove}>{t('elder.remove_yes')}</Button>
      ) : (
        <Button variant="ghost" onClick={() => setRemoving(true)}>{t('elder.remove', { name: card.name })}</Button>
      )}
      {call && <Handset call={call} onClose={() => { setCall(undefined); void reload() }} />}
    </section>
  )
}
