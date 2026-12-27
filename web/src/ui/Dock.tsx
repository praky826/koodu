/** Home, Memories, Moments, Wraps, Profile. The shell shows it on those five screens only. */
import { useLocation, useNavigate } from 'react-router-dom'
import { useT } from '../i18n'
import { I } from './icons'

export const DOCKED = ['/', '/memories', '/moments', '/wraps', '/profile']

export function Dock() {
  const t = useT()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const tab = (to: string, extra = '') => ({
    type: 'button' as const,
    className: `${extra} ${pathname === to ? 'on' : ''}`.trim() || undefined,
    'aria-current': pathname === to ? ('page' as const) : undefined,
    onClick: () => navigate(to),
  })
  return (
    <nav className="dk" aria-label={t('ui.dock.label')}>
      <button {...tab('/')}>
        <I.pot />
        {t('ui.dock.home')}
      </button>
      <button {...tab('/memories')}>
        <I.book />
        {t('ui.dock.memories')}
      </button>
      <button {...tab('/moments', 'sh')} data-testid="photos.shoot">
        <span>
          <I.cam />
        </span>
        {t('ui.dock.moments')}
      </button>
      <button {...tab('/wraps')}>
        <I.gift />
        {t('ui.dock.wraps')}
      </button>
      <button {...tab('/profile')}>
        <I.users />
        {t('ui.dock.profile')}
      </button>
    </nav>
  )
}
