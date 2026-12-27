import { Link } from 'react-router-dom'
import type { Group } from '../../api'
import type { RouteDef, SlotDef, SlotName } from '../../features'
import { useT } from '../../i18n'
import { Camera } from './Camera'
import { Overlay } from './Overlay'
import { Snaps } from './Snaps'
import './photos.css'

function Tile({ group }: { group: Group }) {
  const t = useT()
  return (
    <Link to={`/g/${group.id}/snaps`} className="menu-item" data-testid="photos.tile">
      <span className="menu-mark" aria-hidden="true">🖼️</span>
      <span>{t('photos.snaps')}</span>
    </Link>
  )
}

export const routes: RouteDef[] = [
  { path: '/camera', Component: Camera },
  { path: '/g/:id/snaps', Component: Snaps },
]

export const slots: Partial<Record<SlotName, SlotDef>> = {
  group_menu: { order: 30, Component: Tile },
  overlay: { order: 10, Component: Overlay },
}
