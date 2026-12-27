/** Koodu Connect: interests, and topics two people may both enjoy. */
import type { RouteDef } from '../../features'
import { Interests } from './Interests'
import { Kept, One } from './Talk'

export const routes: RouteDef[] = [
  { path: '/interests', Component: () => <Interests /> },
  { path: '/topics', Component: Kept },
  { path: '/topics/:id', Component: One },
]
