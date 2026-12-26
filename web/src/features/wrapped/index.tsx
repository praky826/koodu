/** Weekly wrapped: its tile on the group screen, the player, and the card sent to the group. */
import { useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import type { Group } from '../../api'
import { on } from '../../bus'
import type { RouteDef, SlotDef, SlotName } from '../../features'
import { useT } from '../../i18n'
import { useLoad } from '../../live'
import { Player } from './Player'
import type { Wrapped } from './types'
import './wrapped.css'

function Tile({ group }: { group: Group }) {
  const t = useT()
  return (
    <Link to={`/g/${group.id}/wrapped`} className="tile wide" data-testid="wrapped.tile">
      <span aria-hidden="true">🎁</span>
      <span>{t('wrapped.title')}</span>
      <span>{t(group.wrapped_ready ? 'wrapped.ready' : 'wrapped.soon')}</span>
    </Link>
  )
}

/** On top of the Snaps screen, once somebody sent it to the group. */
function Pinned({ group }: { group: Group }) {
  const t = useT()
  const { data } = useLoad<Wrapped>(`/groups/${group.id}/wrapped`, ['wrapped'])
  if (!data?.pinned) return null
  return (
    <Link to={`/g/${group.id}/wrapped`} className="card row" data-testid="wrapped.pinned">
      <span aria-hidden="true">🎁</span>
      <b>{t('wrapped.title')}</b>
    </Link>
  )
}

function Opener() {
  const navigate = useNavigate()
  useEffect(() => on('open_wrapped', ({ group_id }) => navigate(`/g/${group_id}/wrapped`)), [navigate])
  return null
}

export const routes: RouteDef[] = [{ path: '/g/:id/wrapped', Component: Player }]

export const slots: Partial<Record<SlotName, SlotDef>> = {
  group: { order: 60, Component: Tile },
  snaps: { order: 10, Component: Pinned },
  overlay: { order: 40, Component: Opener },
}
