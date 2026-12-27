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
  return (
    <>
      <PlantStage plant={plant} mood="dawn" height="42%" floor={0.86} clear={0.22} />
      <Scr top={0} pad="0">
        <div style={{ height: '38dvh' }} />
        <div className="sheet" style={{ paddingBottom: 130 }}>
          <div className="z" data-testid="plant.view">
            <h1>{kind}</h1>
            <p style={{ fontStyle: 'italic', marginTop: 4 }} lang="la">{BOTANICAL[plant.species]}</p>
            <p style={{ color: 'var(--ink)', margin: '12px 0 16px' }}>{t(`plant.${plant.species}.growth`)}</p>
            <ol className="pick-stages" aria-label={t('plant.five')} style={{ listStyle: 'none', padding: 0 }}>
              {[0, 1, 2, 3, 4].map((n) => (
                <li key={n} aria-current={n === plant.stage ? 'step' : undefined} className={`plant-step ${n === plant.stage ? 'on' : ''} ${n > plant.stage ? 'later' : ''}`}>
                  <Mini plant={{ species: plant.species, stage: n }} w="100%" h={84} bare />
                  <span>{t(`core.stage.${n}`)}</span>
                </li>
              ))}
            </ol>
            {full > 0 && <p className="sm" style={{ marginTop: 12 }}>{t(full === 1 ? 'plant.pots_one' : 'plant.pots', { n: full })}</p>}
            <div className="rw" style={{ marginTop: 20 }}>
              <span className="tl"><I.pot /></span>
              <span className="g">
                <span className="mu sm">{t('plant.fresh')}</span>
                <b style={{ display: 'block' }}>{t(`plant.v_${plant.recovering ? 'back' : plant.vitality}`)}</b>
              </span>
            </div>
            <div className="rw" style={{ marginTop: 14 }}>
              <span className="tl bloom"><I.leaf /></span>
              <span className="g">
                <span className="mu sm">{t('plant.signature')}</span>
                <b style={{ display: 'block' }}>{t(`plant.${plant.species}.milestone`)}</b>
              </span>
            </div>
            <div className="sec"><h2>{t('plant.title')}</h2></div>
            <p style={{ marginBottom: 14 }}>{t('plant.lead', { group: group.name })}</p>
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
            <p className="ct" style={{ margin: '18px 0' }}>{t('plant.nobody')}</p>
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
