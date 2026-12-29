/** /g/:id/plant: this courtyard's plant and how it grows. No points and nobody's share. */
import { useRef, useState, type ReactNode } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import type { GroupWithMembers } from '../../api'
import { useT } from '../../i18n'
import { useLoad } from '../../live'
import { useYardScroll } from '../../screens/useYardScroll'
import { dateOf, dayOf } from '../../tulsi'
import { Button } from '../../ui'
import { I } from '../../ui/icons'
import { calmNow } from '../../ui/motion'
import { BOTANICAL, GROWN } from '../../ui/plant/species'
import { Mini, PlantStage } from '../../ui/plant/stage'
import { Hd, Scr, Wait } from '../../ui/screen'
import { useYardTime } from '../../ui/Yard'
import { Days } from './Days'
import { usePlants } from './store'

const RULES: [string, ReactNode][] = [
  ['people', <I.users />],
  ['kinds', <I.branch />],
  ['together', <I.heart />],
  ['bloom', <I.leaf />],
  ['fresh', <I.leaf />],
  ['never', <I.pot />],
]

/** The three ways its leaves can look. */
const LOOKS = [['active', 'active'], ['quiet', 'long'], ['back', 'quiet']] as const

export function PlantPage() {
  const t = useT()
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const load = useLoad<GroupWithMembers>(`/groups/${id}`)
  const { data: group } = load
  const { data: choice } = useLoad<{ may_choose: boolean }>(`/groups/${id}/plant/choice`)
  const [looked, setLooked] = useState<number>()
  const plant = usePlants()?.find((p) => p.group_id === id)
  const mood = useYardTime()
  const { scroll, onScroll, covered } = useYardScroll()
  const how = useRef<HTMLDetailsElement>(null)
  if (!group || !plant) return <><Hd title={t('courtyard.our_plant')} back={`/g/${id}`} /><Scr><Wait load={load} heights={[230, 150, 130]} /></Scr></>
  const kind = t(`plant.${plant.species}.name`)
  const full = plant.pots.length - 1
  const now = plant.recovering ? 'back' : plant.vitality === 'active' ? 'active' : 'quiet'
  const shown = looked ?? plant.day
  const day = (n: number) => t('wrapped.day', { n: dayOf({ ...plant, day: n }) })
  const date = plant.dates[shown - 1]
  return (
    <>
      <PlantStage plant={shown === plant.day ? plant : { ...plant, day: shown, vitality: 'active' }} mood={mood} height="42%" floor={0.7} clear={0.24} scroll={scroll} yard />
      <div className="scr" ref={scroll} onScroll={onScroll}>
        <div className="yard-free" />
        <div className="sheet on-yard">
          <div className="z" data-testid="plant.view">
            <div className="cd plant-now">
              <div className="g">
                <p className="plant-n">{day(plant.day)}</p>
                <p className="mark">{t(`plant.now_${plant.stage}`)}</p>
              </div>
              <figure>
                <Mini plant={{ species: plant.species, day: GROWN }} w={104} h={104} />
                <figcaption className="cap">{t('plant.signature')}</figcaption>
              </figure>
              <p className="sm loops"><i aria-hidden="true" />{t('plant.kolam')}</p>
            </div>
            {full > 0 && <p className="sm" style={{ marginTop: 12 }}>{t(full === 1 ? 'plant.pots_one' : 'plant.pots', { n: full })}</p>}
            <Days species={plant.species} day={shown} now={plant.day} before={full * GROWN} onPick={setLooked} />
            <p className="plant-date" role="status"><b>{day(shown)}</b>{date && <span className="mu" data-testid={`plant.date-${shown}`}> · {dateOf(date)}</span>}</p>
            <p className="plant-tip" data-testid="plant.tip"><I.leaf />{t('courtyard.tip_courtyard')}</p>
            <details ref={how} className="list drawer" data-testid="plant.how" onToggle={() => how.current?.open && how.current.scrollIntoView({ block: 'start', behavior: calmNow() ? 'auto' : 'smooth' })}>
              <summary className="li"><span className="tl"><I.stem /></span><b className="g">{t('plant.title')}</b></summary>
              <div className="plant-more">
                <p>{t(`plant.${plant.species}.why`)} {t(`plant.${plant.species}.growth`)}</p>
                <p className="sm"><i lang="la">{BOTANICAL[plant.species]}</i></p>
                <p className="rw"><span className="tl round"><I.leaf /></span><span className="g"><span className="sm">{t('plant.signature')}</span><b>{t(`plant.${plant.species}.milestone`)}</b></span></p>
                <h2>{t('plant.fresh')}</h2>
                <div className="looks" data-testid="plant.looks">
                  {LOOKS.map(([key, vitality]) => (
                    <span key={key} className={key === now ? 'on' : ''} aria-current={key === now ? 'true' : undefined}>
                      <Mini plant={{ species: plant.species, day: Math.max(4, plant.day), vitality }} w="100%" h={96} bare />
                      <b>{t(`plant.look_${key}`)}</b>
                      <span className="mu sm">{t(`plant.look_${key}_text`)}</span>
                    </span>
                  ))}
                </div>
                <p>{t('plant.rule')}</p>
                {RULES.map(([key, icon]) => (
                  <div key={key} className="rw" style={{ alignItems: 'flex-start' }}>
                    <span className="tl round">{icon}</span>
                    <div className="g">
                      <h3>{t(`plant.${key}`)}</h3>
                      <p>{t(`plant.${key}_text`)}</p>
                    </div>
                  </div>
                ))}
                <p>{t('plant.nobody')}</p>
              </div>
            </details>
            {choice?.may_choose && (
              <div style={{ marginTop: 16 }}>
                <Button variant="ghost" data-testid="plant.change" onClick={() => navigate(`/g/${id}/choose`)}><I.leaf />{t('plant.change')}</Button>
                <p className="sm ct" style={{ marginTop: 12 }}>{t('plant.change_text')}</p>
              </div>
            )}
          </div>
        </div>
      </div>
      <Hd title={kind} small={group.name} back={`/g/${id}`} over className={covered ? 'solid' : 'scene'} />
    </>
  )
}
