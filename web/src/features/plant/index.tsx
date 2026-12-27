/** The group's tulsi: small in My groups, large at the top of the group screen, and its own view. */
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

const progressOf = (data: PlantState) => (data.next_at ? data.drops / data.next_at : 1)

function View({ data }: { data: PlantState }) {
  const t = useT()
  const progress = progressOf(data)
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
  // Loaded once for the tile and the view: reading it is what clears `grew`.
  const { data } = useLoad<PlantState>(`/groups/${group.id}/plant`, ['plant'])
  return (
    <>
      <button type="button" className="plant-tile" data-testid="plant.tile" onClick={() => setOpen(true)}>
        <span className="plant-scene">
          {data && <Plant stage={data.stage} progress={progressOf(data)} scene unfurl={data.grew} />}
        </span>
        <span>{t('plant.title')}</span>
        <span className="hint">{t(`core.stage.${data?.stage ?? group.stage}`)}</span>
      </button>
      {open && data && (
        <Sheet title={t('plant.title')} onClose={() => setOpen(false)}>
          <View data={data} />
        </Sheet>
      )}
    </>
  )
}

export const slots: Record<string, SlotDef> = {
  home: { order: 10, Component: Mini },
  group_top: { order: 10, Component: Tile },
}
