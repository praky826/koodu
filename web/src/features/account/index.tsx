/** Leaving, safety and the account: parts in other screens, and the privacy page. */
import type { RouteDef, SlotDef, SlotName } from '../../features'
import './account.css'
import { ContentMenu } from './ContentMenu'
import { Member } from './Member'
import { Privacy } from './Privacy'
import { Settings } from './Settings'

export const routes: RouteDef[] = [{ path: '/privacy', Component: Privacy, public: true }]

export const slots: Partial<Record<SlotName, SlotDef>> = {
  member: { order: 10, Component: Member },
  content_menu: { order: 10, Component: ContentMenu },
  settings: { order: 30, Component: Settings },
}
