import { NavLink } from 'react-router-dom'
import { useT } from '../i18n'

export function Tabs() {
  const t = useT()
  return (
    <nav className="tabs">
      <NavLink to="/" end>
        {t('core.groups')}
      </NavLink>
      <NavLink to="/stories">{t('core.stories')}</NavLink>
    </nav>
  )
}
