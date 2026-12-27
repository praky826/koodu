/** Home, Photo, Memories. The shell shows it on Home and Memories only. */
import { useLocation, useNavigate } from 'react-router-dom'
import { useT } from '../i18n'
import { I } from './icons'

export function Dock() {
  const t = useT()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const tab = (to: string) => ({
    type: 'button' as const,
    className: pathname === to ? 'on' : undefined,
    'aria-current': pathname === to ? ('page' as const) : undefined,
    onClick: () => navigate(to),
  })
  return (
    <nav className="dk">
      <button {...tab('/')}>
        <I.pot />
        {t('ui.dock.home')}
      </button>
      <button type="button" data-testid="photos.shoot" onClick={() => navigate('/camera', { state: { from: pathname } })}>
        <I.cam />
        {t('ui.dock.photo')}
      </button>
      <button {...tab('/memories')}>
        <I.book />
        {t('ui.dock.memories')}
      </button>
    </nav>
  )
}
