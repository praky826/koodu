import type { SlotDef, SlotName } from '../../features'
import { Overlay } from './Overlay'
import { Tile } from './Tile'
import './calls.css'

export const slots: Partial<Record<SlotName, SlotDef>> = {
  group_menu: { order: 20, Component: Tile },
  overlay: { order: 20, Component: Overlay },
}
