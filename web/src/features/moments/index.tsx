import type { RouteDef } from '../../features'
import { Moments } from './Moments'
import { New } from './New'
import { Viewer } from './Viewer'
import './moments.css'

export const routes: RouteDef[] = [
  { path: '/moments', Component: Moments },
  { path: '/moments/new', Component: New },
  { path: '/moments/g/:id', Component: Viewer },
]
