/** /close: who is close to you, which decides who a private recording is offered to first. */
import type { RouteDef } from '../../features'
import { Circles } from './Circles'

export const routes: RouteDef[] = [{ path: '/close', Component: Circles }]
