/** A courtyard's beginnings and its page of likes. The courtyard itself is screens/Group. */
import type { RouteDef } from '../../features'
import { About } from './About'
import { Invite } from './Invite'
import { NewCourtyard } from './New'
import './courtyard.css'

export const routes: RouteDef[] = [
  { path: '/new', Component: NewCourtyard },
  { path: '/g/:id/about', Component: About },
  { path: '/g/:id/invite', Component: Invite },
]
