/** /g/:id/plant: this courtyard's plant and how it grows. No points and nobody's share. */
import type { ReactNode } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import type { GroupWithMembers } from '../../api'
import { useT } from '../../i18n'
import { useLoad } from '../../live'
import { Button } from '../../ui'
import { I } from '../../ui/icons'
import { BOTANICAL } from '../../ui/plant/species'
import { Mini, PlantStage } from '../../ui/plant/stage'
import { Hd, Scr } from '../../ui/screen'
import { usePlants } from './store'

const RULES: [string, ReactNode][] = [
  ['people', <I.users />],
  ['kinds', <I.branch />],
  ['together', <I.heart />],
  ['bloom', <I.leaf />],
  ['fresh', <I.leaf />],
  ['never', <I.pot />],
]

/** The three ways its leaves can look. What has grown is the same in each. */
const LOOKS = [['active', 'active'], ['quiet', 'sleeping'], ['back', 'quiet']] as const

export function PlantPage() {
  const t = useT()
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const { data: group, error } = useLoad<GroupWithMembers>(`/groups/${id}`)
  const { data: choice } = useLoad<{ may_choose: boolean }>(`/groups/${id}/plant/choice`)
  const plant = usePlants()?.find((p) => p.group_id === id)
  if (error) return <Hd title={t(error.messageKey)} back="/" />
  if (!group || !plant) return <Hd title={t('plant.title')} back={`/g/${id}`} />
  const kind = t(`plant.${plant.species}.name`)
  const full = plant.pots.length - 1
  const now = plant.recovering ? 'back' : plant.vitality === 'active' ? 'active' : 'quiet'
  return (
    <>
      <PlantStage plant={plant} mood="dawn" height="42%" floor={0.86} clear={0.22} />
      <Scr top={0} pad="0">
        <div style={{ height: '38dvh' }} />
        <div className="sheet" style={{ paddingBottom: 130 }}>
          <div className="z" data-testid="plant.view">
            <h1>{kind}</h1>
            <p style={{ margin: '6px 0 18px' }}>{t(`plant.${plant.species}.why`)}</p>
            <ol className="pick-stages" aria-label={t('plant.five')} style={{ listStyle: 'none', padding: 0 }}>
              {[0, 1, 2, 3, 4].map((n) => (
                <li key={n} aria-current={n === plant.stage ? 'step' : undefined} className={`plant-step ${n === plant.stage ? 'on' : ''} ${n > plant.stage ? 'later' : ''}`}>
                  <Mini plant={{ species: plant.species, stage: n }} w="100%" h={84} bare />
                  <span>{t(`core.stage.${n}`)}</span>
                </li>
              ))}
            </ol>
            {full > 0 && <p className="sm" style={{ marginTop: 12 }}>{t(full === 1 ? 'plant.pots_one' : 'plant.pots', { n: full })}</p>}
            <div className="sec"><h2>{t('plant.fresh')}</h2></div>
            <div className="looks" data-testid="plant.looks">
              {LOOKS.map(([key, vitality]) => (
                <span key={key} className={key === now ? 'on' : ''} aria-current={key === now ? 'true' : undefined}>
                  <Mini plant={{ species: plant.species, stage: Math.max(1, plant.stage), vitality }} w="100%" h={104} bare />
                  <b>{t(`plant.look_${key}`)}</b>
                  <span className="mu sm">{t(`plant.look_${key}_text`)}</span>
                </span>
              ))}
            </div>
            <p className="ct" style={{ marginTop: 14 }}>{t('plant.rule')}</p>
            <div className="rw" style={{ marginTop: 22 }}>
              <span className="tl bloom"><I.leaf /></span>
              <span className="g">
                <span className="mu sm">{t('plant.signature')}</span>
                <b style={{ display: 'block' }}>{t(`plant.${plant.species}.milestone`)}</b>
              </span>
            </div>
            <details className="more" data-testid="plant.how">
              <summary>{t('plant.title')}</summary>
            <p className="sm"><i lang="la">{BOTANICAL[plant.species]}</i></p>
            <p style={{ margin: '6px 0 16px' }}>{t(`plant.${plant.species}.growth`)}</p>
            <div className="cols">
              {RULES.map(([key, icon]) => (
                <div key={key} className="rw" style={{ alignItems: 'flex-start' }}>
                  <span className="tl">{icon}</span>
                  <div className="g">
                    <h3>{t(`plant.${key}`)}</h3>
                    <p style={{ marginTop: 3 }}>{t(`plant.${key}_text`)}</p>
                  </div>
                </div>
              ))}
            </div>
            <p style={{ margin: '18px 0' }}>{t('plant.nobody')}</p>
            </details>
            {choice?.may_choose && (
              <>
                <Button variant="ghost" data-testid="plant.change" onClick={() => navigate(`/g/${id}/choose`)}><I.leaf />{t('plant.change')}</Button>
                <p className="sm ct" style={{ marginTop: 8 }}>{t('plant.change_text')}</p>
              </>
            )}
          </div>
        </div>
      </Scr>
      <Hd title="" back={`/g/${id}`} clear />
    </>
  )
}
