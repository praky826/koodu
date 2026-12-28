/** Ask Koodu: the family map made from the echoes, and questions answered from them. */
import type { RouteDef } from '../../features'
import { Ask } from './Ask'
import { FamilyMap } from './FamilyMap'
import { One } from './One'

export const routes: RouteDef[] = [
  { path: '/ask', Component: Ask },
  { path: '/map', Component: FamilyMap },
  { path: '/map/:id', Component: One },
]
