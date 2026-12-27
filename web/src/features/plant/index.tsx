/** The group's tulsi: how it grows, and the screen for a new stage. */
import type { RouteDef } from '../../features'
import { Grow } from './Grow'
import { PlantPage } from './PlantPage'

export const routes: RouteDef[] = [
  { path: '/g/:id/plant', Component: PlantPage },
  { path: '/g/:id/grow', Component: Grow },
]
