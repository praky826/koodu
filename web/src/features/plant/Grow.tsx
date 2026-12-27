/** /g/:id/grow: shown when the plant reaches a new stage. */
import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useT } from '../../i18n'
import { useLoad } from '../../live'
import { Button } from '../../ui'
import { PlantStage } from '../../ui/plant/stage'
import { Foot } from '../../ui/screen'
import type { VoiceList } from '../tasks/quests'
import { usePlants } from './store'

export function Grow() {
  const t = useT()
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const plant = usePlants()?.find((p) => p.group_id === id)
  const { data: voice } = useLoad<VoiceList>('/voice')
  // It arrives as it was, and grows in front of you.
  const [old, setOld] = useState(true)
  useEffect(() => {
    const timer = setTimeout(() => setOld(false), 900)
    return () => clearTimeout(timer)
  }, [])
  if (!plant) return null
  const from = old && plant.stage > 0 ? { ...plant, stage: plant.stage - 1 } : undefined
  const kind = t(`plant.${plant.species}.name`)
  const flowered = plant.stage === 4
  const note = flowered ? voice?.received.find((n) => n.is_new) : undefined

  return (
    <>
      <PlantStage plant={from ?? plant} mood="dawn" floor={0.8} clear={0.3} />
      <div className="abs ct" style={{ top: 'calc(var(--sb) + 32px)', left: 24, right: 24 }}>
        <h1>
          {flowered ? t(`plant.${plant.species}.milestone`) : t('plant.grown', { group: plant.name, plant: kind, stage: t(`core.stage.${plant.stage}`) })}
        </h1>
        <p style={{ marginTop: 6, fontSize: 19, color: 'var(--ink)' }}>
          {note ? t('ui.grow.left_note', { name: note.from.name }) : t('ui.grow.all')}
        </p>
      </div>
      <Foot plain>
        {note ? (
          <Button onClick={() => navigate(`/memories/note/${note.id}`)}>{t('ui.grow.listen')}</Button>
        ) : (
          <Button onClick={() => navigate(`/g/${id}`)}>{t('ui.common.continue')}</Button>
        )}
      </Foot>
    </>
  )
}
