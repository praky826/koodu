/** Weekly wraps: the tab, and the week's pages. */
import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { on } from '../../bus'
import type { RouteDef, SlotDef, SlotName } from '../../features'
import { Player } from './Player'
import { Wraps } from './Wraps'

function Opener() {
  const navigate = useNavigate()
  useEffect(() => on('open_wrapped', ({ group_id }) => navigate(`/wrapped/${group_id}`)), [navigate])
  return null
}

export const routes: RouteDef[] = [
  { path: '/wraps', Component: Wraps },
  { path: '/wrapped/:id', Component: Player },
  { path: '/g/:id/wrapped', Component: Player }, // older links
]

export const slots: Partial<Record<SlotName, SlotDef>> = {
  overlay: { order: 40, Component: Opener },
}
