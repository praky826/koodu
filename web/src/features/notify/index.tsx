/** Notifications: permission, switches and the 4 pm camera. */
import { useEffect } from 'react'
import type { SlotDef, SlotName } from '../../features'
import { CallTimes } from '../elder/CallTimes'
import { Overlay } from './Overlay'
import { forget } from './push'
import { Settings } from './Settings'

/** On the signed-out screens: draws nothing. */
function SignedOut() {
  useEffect(() => void forget().catch(() => {}), [])
  return null
}

export const slots: Partial<Record<SlotName, SlotDef>> = {
  welcome: { order: 90, Component: SignedOut },
  // After the language row (order 10), and before the account (30).
  settings: { order: 20, Component: () => (<><Settings /><CallTimes /></>) },
  overlay: { order: 30, Component: Overlay },
}
