/** The group's plant, a tulsi or an apple tree: small in My groups, large at the top of the group screen, and its own view. */
import { useState } from 'react'
import type { Group } from '../../api'
import type { SlotDef } from '../../features'
import { useT } from '../../i18n'
import { Sheet } from '../../ui'
import { Courtyard, Plant } from '../../ui/plant/Plant'
import { kindOf, stageKey } from '../../ui/plant/kind'
import { type Live, usePlant } from './live'
import './plant.css'

const ICON = { thirst: '💧', sun: '☀️', pests: '🐞', wind: '🍃', cold: '❄️' }

function Mini({ group }: { group: Group }) {
  return (
    <span className="plant-mini" data-testid="plant.mini">
      <Plant kind={kindOf(group)} stage={group.stage} thumb />
    </span>
  )
}

function View({ group, live }: { group: Group; live: Live }) {
  const t = useT()
  const kind = kindOf(group)
  const stage = t(stageKey(kind, live.plant.stage))
  return (
    <div className="stack" data-testid="plant.view">
      <div className="plant-scene">
        <Courtyard kind={kind} {...live} label={stage} />
      </div>
      <p className="plant-stage" data-testid="plant.stage">{stage}</p>
      {live.plant.trouble && (
        <p className="plant-why" data-testid="plant.why">
          <b>{t(`plant.${live.plant.trouble}`)}</b> {t('plant.recover')}
        </p>
      )}
      <p className="hint plant-hint">{t('plant.hint')}</p>
      {kind === 'tulsi' && <p className="hint plant-hint">{t('plant.month')}</p>}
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
          {live && <Courtyard kind={kindOf(group)} {...live} />}
        </div>
        <button type="button" className="plant-tile" data-testid="plant.tile" onClick={() => setOpen(true)}>
          <span>{t('plant.title')}</span>
          <span className="hint">{t(stageKey(kindOf(group), live?.plant.stage ?? group.stage))}</span>
          {live?.plant.trouble && (
            <span className="plant-trouble" data-testid="plant.trouble">
              <span aria-hidden="true">{ICON[live.plant.trouble]} </span>
              {t(`plant.${live.plant.trouble}`)}
            </span>
          )}
        </button>
      </div>
      {open && live && (
        <Sheet title={t('plant.title')} onClose={() => setOpen(false)}>
          <View group={group} live={live} />
        </Sheet>
      )}
    </>
  )
}

export const slots: Record<string, SlotDef> = {
  home: { order: 10, Component: Mini },
  group_top: { order: 10, Component: Tile },
}
