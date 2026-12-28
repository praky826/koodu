/** One card on the first visit to a courtyard: whom to begin with. Can be left at once. */
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import type { Group } from '../../api'
import { useT } from '../../i18n'
import { Button } from '../../ui'
import { I } from '../../ui/icons'
import { Li } from '../../ui/screen'

const SEEN = 'koodu_tour_seen'

/** `alone`: nobody else has joined yet. */
export function Tour({ group, alone }: { group: Group; alone: boolean }) {
  const t = useT()
  const navigate = useNavigate()
  const dialog = useRef<HTMLDialogElement>(null)
  const [open, setOpen] = useState(() => !localStorage.getItem(SEEN))
  useEffect(() => {
    if (open && !dialog.current?.open) dialog.current?.showModal()
  }, [open])
  if (!open) return null
  const end = () => {
    localStorage.setItem(SEEN, '1')
    setOpen(false)
  }
  const go = (to: string) => () => {
    end()
    navigate(to)
  }
  return (
    <dialog ref={dialog} className="layer under" aria-label={t('calls.who_more')} onClose={end}>
      <div className="panel" data-testid="courtyard.tour">
        <h2>{t('calls.who_more')}</h2>
        <p>{t('courtyard.tour_text', { plant: t(`plant.${group.species}.name`) })}</p>
        {!group.has_elder && (
          <Li icon={<I.call />} title={t('calls.elder')} sub={t('calls.elder_text')} onClick={go(`/g/${group.id}/ajji`)} />
        )}
        {alone ? (
          <Li icon={<I.link />} title={t('calls.app')} sub={t('calls.app_text')} onClick={go(`/g/${group.id}/invite`)} />
        ) : (
          <Li icon={<I.cam />} title={t('courtyard.tour_go')} sub={t('courtyard.tour_go_text')} onClick={go(`/moments/new?g=${group.id}`)} />
        )}
        <Button variant="quiet" data-testid="courtyard.tour_skip" onClick={end}>{t('courtyard.tour_skip')}</Button>
      </div>
    </dialog>
  )
}
