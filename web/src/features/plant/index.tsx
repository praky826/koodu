/** The group's tulsi: small in My groups, large at the top of the group screen, and its own view. */
import { useState } from 'react'
import type { Group } from '../../api'
import type { SlotDef } from '../../features'
import { useT } from '../../i18n'
import { Sheet } from '../../ui'
import { Courtyard, Plant } from '../../ui/plant/Plant'
import { type Live, usePlant } from './live'
import './plant.css'

function Mini({ group }: { group: Group }) {
  return (
    <span className="plant-mini" data-testid="plant.mini">
      <Plant stage={group.stage} thumb />
    </span>
  )
}

function View({ live }: { live: Live }) {
  const t = useT()
  const stage = t(`core.stage.${live.plant.stage}`)
  return (
    <div className="stack" data-testid="plant.view">
      <div className="plant-scene">
        <Courtyard {...live} label={stage} />
      </div>
      <p className="plant-stage" data-testid="plant.stage">{stage}</p>
      <p className="hint plant-hint">{t('plant.hint')}</p>
    </div>
  )
}

function Tile({ group }: { group: Group }) {
  const t = useT()
  const [open, setOpen] = useState(false)
  // Loaded once for the tile and the view: reading it is what moves `seen`.
  const live = usePlant(group)
  return (
    <>
      <div className="plant-stand">
        <div className="plant-scene" data-testid="plant.scene">
          {live && <Courtyard {...live} />}
        </div>
        <button type="button" className="plant-tile" data-testid="plant.tile" onClick={() => setOpen(true)}>
          <span>{t('plant.title')}</span>
          <span className="hint">{t(`core.stage.${live?.plant.stage ?? group.stage}`)}</span>
        </button>
      </div>
      {open && live && (
        <Sheet title={t('plant.title')} onClose={() => setOpen(false)}>
          <View live={live} />
        </Sheet>
      )}
    </>
  )
}

export const slots: Record<string, SlotDef> = {
  home: { order: 10, Component: Mini },
  group_top: { order: 10, Component: Tile },
}
