/** Notifications: permission, switches and the 4 pm camera. */
import { useEffect } from 'react'
import type { SlotDef, SlotName } from '../../features'
import { Choices } from '../account/Choices'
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
  // After the language row (order 10): the wrap choice, then "Account and privacy".
  settings: { order: 20, Component: () => (<><Choices /><Settings /></>) },
  overlay: { order: 30, Component: Overlay },
}
