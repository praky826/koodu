/** Try the demo: the way in, the "Sample data" label and the clock controls. */
import type { SlotDef, SlotName } from '../../features'
import { Overlay } from './Overlay'
import { Pin } from './Pin'
import { TryDemo } from './TryDemo'
import './demo.css'

export const slots: Partial<Record<SlotName, SlotDef>> = {
  welcome: { order: 1, Component: TryDemo },
  overlay: { order: 50, Component: Overlay },
  settings: { order: 40, Component: Pin }, // under Delete account
}
