/** The group's plant: choosing it, how it grows, the screen for a new stage, and its water. */
import type { RouteDef } from '../../features'
import { Grow } from './Grow'
import { Picker } from './Picker'
import { PlantPage } from './PlantPage'
import { Rain } from './Rain'

export const routes: RouteDef[] = [
  { path: '/g/:id/plant', Component: PlantPage },
  { path: '/g/:id/choose', Component: Picker },
  { path: '/g/:id/grow', Component: Grow },
]

export const slots = { overlay: { order: 25, Component: Rain } }
