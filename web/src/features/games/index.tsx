/** Games played side by side. The list itself is drawn on /play, above the photo games. */
import type { RouteDef } from '../../features'
import { Round } from './Round'

export const routes: RouteDef[] = [{ path: '/play/round/:game', Component: Round }]
