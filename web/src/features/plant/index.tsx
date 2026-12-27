/** The group's tulsi: small in My groups, a tile on the group screen, and its own view. */
import { useState } from 'react'
import type { Group } from '../../api'
import type { SlotDef } from '../../features'
import { useT } from '../../i18n'
import { useLoad } from '../../live'
import { Sheet } from '../../ui'
import { Plant } from '../../ui/plant/Plant'
import './plant.css'

type PlantState = { stage: number; drops: number; next_at: number | null; grew: boolean }

function Mini({ group }: { group: Group }) {
  return (
    <span className="plant-mini" data-testid="plant.mini">
      <Plant stage={group.stage} thumb />
    </span>
  )
}

function View({ group }: { group: Group }) {
  const t = useT()
  const { data } = useLoad<PlantState>(`/groups/${group.id}/plant`, ['plant'])
  if (!data) return null
  const progress = data.next_at ? data.drops / data.next_at : 1
  const stage = t(`core.stage.${data.stage}`)
  return (
    <div className="stack" data-testid="plant.view">
      <div className="plant-scene">
        <Plant stage={data.stage} progress={progress} scene unfurl={data.grew} label={stage} />
      </div>
      <p className="plant-stage" data-testid="plant.stage">{stage}</p>
      <div className="plant-bar" aria-hidden="true">
        <i style={{ width: `${progress * 100}%` }} />
      </div>
      <p className="hint plant-hint">{t('plant.hint')}</p>
    </div>
  )
}

function Tile({ group }: { group: Group }) {
  const t = useT()
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" className="tile" data-testid="plant.tile" onClick={() => setOpen(true)}>
        <span className="plant-thumb">
          <Plant stage={group.stage} thumb />
        </span>
        <span>{t('plant.title')}</span>
        <span>{t(`core.stage.${group.stage}`)}</span>
      </button>
      {open && (
        <Sheet title={t('plant.title')} onClose={() => setOpen(false)}>
          <View group={group} />
        </Sheet>
      )}
    </>
  )
}

export const slots: Record<string, SlotDef> = {
  home: { order: 10, Component: Mini },
  group: { order: 10, Component: Tile },
}
