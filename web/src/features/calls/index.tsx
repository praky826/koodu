import type { SlotDef, SlotName } from '../../features'
import './calls.css'
import { Overlay } from './Overlay'

export const slots: Partial<Record<SlotName, SlotDef>> = {
  overlay: { order: 20, Component: Overlay },
}
