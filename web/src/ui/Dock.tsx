/** Home, Moments, Memories, You: on every screen except the ones that need all of it. */
import { useLocation, useNavigate } from 'react-router-dom'
import { useT } from '../i18n'
import { I } from './icons'

const TABS = [
  { to: '/', name: 'home', Icon: I.pot, on: /^\/(g\/[^/]+(\/plant)?|play)?$/ },
  { to: '/moments', name: 'moments', Icon: I.cam, on: /^\/moments$/ },
  { to: '/memories', name: 'memories', Icon: I.book, on: /^\/(memories|wraps)$/ },
  { to: '/profile', name: 'you', Icon: I.you, on: /^\/(profile|settings|help|topics)$/ },
]
export const docked = (path: string) => TABS.some((tab) => tab.on.test(path))

export function Dock() {
  const t = useT()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  return (
    <nav className="dk" aria-label={t('ui.dock.label')}>
      {TABS.map(({ to, name, Icon, on }) => {
        const here = on.test(pathname)
        return (
          <button key={to} type="button" className={here ? 'on' : undefined} aria-current={here ? (pathname === to ? 'page' : 'true') : undefined}
            data-testid={`dock.${name}`} onClick={() => navigate(to)}>
            <span><Icon /></span>
            {t(`ui.dock.${name}`)}
          </button>
        )
      })}
    </nav>
  )
}
