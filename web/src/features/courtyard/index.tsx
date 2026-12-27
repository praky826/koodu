/** The courtyard's own page of likes. The courtyard itself is screens/Group. */
import type { RouteDef } from '../../features'
import { About } from './About'
import './courtyard.css'

export const routes: RouteDef[] = [{ path: '/g/:id/about', Component: About }]
