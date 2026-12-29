/** /g/:id/grow: shown when the plant reaches a new stage. */
import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useT } from '../../i18n'
import { useLoad } from '../../live'
import { useTulsis } from '../../tulsi'
import { Button } from '../../ui'
import { PlantStage } from '../../ui/plant/stage'
import { Foot, Hd, Scr, Wait } from '../../ui/screen'
import { useYardTime } from '../../ui/Yard'
import type { VoiceList } from '../tasks/quests'
import { usePlants } from './store'

export function Grow() {
  const t = useT()
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const mood = useYardTime()
  const load = useTulsis()
  const plant = usePlants()?.find((p) => p.group_id === id)
  const { data: voice } = useLoad<VoiceList>('/voice')
  // It arrives as it was, and grows in front of you.
  const [old, setOld] = useState(true)
  useEffect(() => {
    const timer = setTimeout(() => setOld(false), 900)
    return () => clearTimeout(timer)
  }, [])
  if (!plant) return <><Hd title="" back={`/g/${id}`} /><Scr><Wait load={load} heights={[420, 80]} /></Scr></>
  const from = old && plant.day > 1 ? { ...plant, day: plant.day - 1 } : undefined
  const kind = t(`plant.${plant.species}.name`)
  const flowered = plant.stage === 4
  const note = flowered ? voice?.received.find((n) => n.is_new) : undefined

  return (
    <>
      <PlantStage plant={from ?? plant} mood={mood} height="68%" floor={0.8} clear={0.2} yard />
      <Scr top={0} pad="0 20px 24px" className="grow">
        <div className="yard-free" />
        <div className="grow-words" role="status">
          <h1>
            {flowered ? t(`plant.${plant.species}.milestone`) : t('plant.grown', { group: plant.name, plant: kind, stage: t(`core.stage.${plant.stage}`) })}
          </h1>
          <p className="read">{note ? t('ui.grow.left_note', { name: note.from.name }) : t('ui.grow.all')}</p>
        </div>
      </Scr>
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
