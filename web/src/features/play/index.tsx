/** Throwback Detective: /play?g= (from Scenes) lists a courtyard's games, /play/new?g= makes one. */
import type { RouteDef } from '../../features'
import { Game } from './Game'
import { List } from './List'
import { New } from './New'
import './throwback.css'

export const routes: RouteDef[] = [
  { path: '/play', Component: List },
  { path: '/play/new', Component: New },
  { path: '/play/:id', Component: Game },
]
