/** Weekly wrapped: the week's pages. Memories and the group screen link to it. */
import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { on } from '../../bus'
import type { RouteDef, SlotDef, SlotName } from '../../features'
import { Player } from './Player'

function Opener() {
  const navigate = useNavigate()
  useEffect(() => on('open_wrapped', ({ group_id }) => navigate(`/g/${group_id}/wrapped`)), [navigate])
  return null
}

export const routes: RouteDef[] = [{ path: '/g/:id/wrapped', Component: Player }]

export const slots: Partial<Record<SlotName, SlotDef>> = {
  overlay: { order: 40, Component: Opener },
}
