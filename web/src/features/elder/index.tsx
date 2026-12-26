import type { SlotDef, SlotName } from '../../features'
import { Tile } from './Tile'
import './elder.css'

export const slots: Partial<Record<SlotName, SlotDef>> = {
  group: { order: 50, Component: Tile },
}
