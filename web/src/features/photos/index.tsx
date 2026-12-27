import type { RouteDef, SlotDef, SlotName } from '../../features'
import { Camera } from './Camera'
import { Overlay } from './Overlay'
import { Pile } from './Pile'
import { Snaps } from './Snaps'
import './photos.css'

export const routes: RouteDef[] = [
  { path: '/camera', Component: Camera },
  { path: '/g/:id/snaps', Component: Snaps },
]

export const slots: Partial<Record<SlotName, SlotDef>> = {
  group: { order: 40, Component: Pile },
  overlay: { order: 10, Component: Overlay },
}
