/** The grandparent: their page at /g/:id/ajji. The group screen draws its own row to it. */
import type { RouteDef } from '../../features'
import { Ajji } from './Ajji'
import './elder.css'

export const routes: RouteDef[] = [{ path: '/g/:id/ajji', Component: Ajji }]
