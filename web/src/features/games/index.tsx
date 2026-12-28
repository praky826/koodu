/** Games played side by side. The list itself is drawn on /play, above the photo games. */
import type { RouteDef } from '../../features'
import { Round } from './Round'
import { MORE_GAMES } from './shown'

export const routes: RouteDef[] = MORE_GAMES ? [{ path: '/play/round/:game', Component: Round }] : []
