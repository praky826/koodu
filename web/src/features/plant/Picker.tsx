/**
 * /g/:id/choose: which plant this courtyard grows. One is recommended, the rest are a tap
 * away, and leaving keeps the plant there is. Only the look changes: every stage, pot and
 * milestone stays (server/koodu/species.py).
 */
import { useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { api, type ApiError, type GroupType, type GroupWithMembers } from '../../api'
import { useT } from '../../i18n'
import { useLoad } from '../../live'
import { Button, toast } from '../../ui'
import { I } from '../../ui/icons'
import { BOTANICAL, SPECIES, type Species } from '../../ui/plant/species'
import { Mini, PlantStage } from '../../ui/plant/stage'
import { Foot, Hd, Scr } from '../../ui/screen'

type Choice = { species: Species; chosen: boolean; recommended: Species; type: GroupType; may_choose: boolean }

export function Picker() {
  const t = useT()
  const navigate = useNavigate()
  const { id = '' } = useParams()
  const fresh = useSearchParams()[0].has('new')
  const { data: group, error } = useLoad<GroupWithMembers>(`/groups/${id}`)
  const { data } = useLoad<Choice>(`/groups/${id}/plant/choice`)
  const [picked, setPicked] = useState<Species>()
  const [looking, setLooking] = useState<Species>()
  const [busy, setBusy] = useState(false)
  const name = (s: Species) => t(`plant.${s}.name`)

  if (error) return <Hd title={t(error.messageKey)} back="/" />
  if (!data || !group) return <Hd title="" back={`/g/${id}`} />
  if (!data.may_choose)
    return (
      <>
        <Hd title="" back={`/g/${id}/plant`} />
        <Scr><p>{t('plant.only_maker')}</p></Scr>
      </>
    )

  const on = picked ?? (data.chosen ? data.species : data.recommended)
  const next = () => navigate(fresh ? `/g/${id}/invite?new` : `/g/${id}`, { replace: true })
  const confirm = async (species: Species) => {
    setBusy(true)
    try {
      await api('PUT', `/groups/${id}/plant/choice`, { species })
      if (!fresh) toast(t('plant.chosen', { plant: name(species) }))
      next()
    } catch (problem) {
      toast(t((problem as ApiError).messageKey))
      setBusy(false)
    }
  }

  if (looking)
    return <Look key={looking} species={looking} busy={busy} onBack={() => setLooking(undefined)} onChoose={() => void confirm(looking)} />

  const surprise = () => {
    const others = SPECIES.filter((s) => s !== on)
    setPicked(others[Math.floor(Math.random() * others.length)])
  }
  return (
    <>
      <Hd title="" back={fresh ? undefined : () => navigate(-1)} />
      <Scr pad="0 18px 210px">
        <h1>{t('plant.pick')}</h1>
        <p style={{ margin: '8px 0 18px' }}>{t('plant.pick_hint')}</p>
        <button type="button" className="pick-main" data-testid="plant.recommended" data-species={on} onClick={() => setLooking(on)}>
          <PlantStage plant={{ species: on, stage: 4 }} floor={0.84} clear={0.1} />
          <span className="pick-words">
            {on === data.recommended && <span className="chip">{t('plant.recommended', { type: t(`core.${data.type}`) })}</span>}
            <b>{name(on)}</b>
            <span>{t(`plant.${on}.why`)}</span>
          </span>
        </button>
        <div className="sec">
          <h2>{t('plant.others')}</h2>
          <button type="button" className="chip" data-testid="plant.surprise" onClick={surprise}><I.dice />{t('plant.surprise')}</button>
        </div>
        <div className="pick-grid" role="group" aria-label={t('plant.others')}>
          {SPECIES.map((s) => (
            <div key={s} className={`pick ${s === on ? 'on' : ''}`}>
              <button type="button" aria-pressed={s === on} data-testid={`plant.pick-${s}`} onClick={() => setPicked(s)}>
                <Mini plant={{ species: s, stage: 4 }} w="100%" h={150} />
                <b>{name(s)}</b>
                <span className="mu sm">{t(`plant.${s}.short`)}</span>
                {s === on && <span className="pick-on"><I.chk /></span>}
              </button>
              <button type="button" className="pick-more" aria-label={t('plant.see_named', { plant: name(s) })} onClick={() => setLooking(s)}>
                {t('plant.see')}
              </button>
            </div>
          ))}
        </div>
      </Scr>
      <Foot>
        <Button disabled={busy} data-testid="plant.confirm" onClick={() => void confirm(on)}>{t('plant.confirm')}</Button>
        <Button variant="quiet" data-testid="plant.later" onClick={next}>{t(fresh ? 'plant.later' : 'plant.keep')}</Button>
      </Foot>
    </>
  )
}

/** One plant: its names, how it grows, all five stages and what it does when it flourishes. */
function Look({ species, busy, onBack, onChoose }: { species: Species; busy: boolean; onBack: () => void; onChoose: () => void }) {
  const t = useT()
  const [stage, setStage] = useState(4)
  return (
    <>
      <PlantStage plant={{ species, stage }} mood="dawn" height="48%" floor={0.86} clear={0.2} />
      <Scr top={0} pad="0 0 0">
        <div style={{ height: '44dvh' }} />
        <div className="sheet" style={{ paddingBottom: 120 }}>
          <div className="z">
            <h1>{t(`plant.${species}.name`)}</h1>
            <p style={{ marginTop: 4, fontStyle: 'italic' }} lang="la">{BOTANICAL[species]}</p>
            <p style={{ margin: '14px 0 18px', color: 'var(--ink)' }}>{t(`plant.${species}.growth`)}</p>
            <div className="pick-stages" role="group" aria-label={t('plant.five')}>
              {[0, 1, 2, 3, 4].map((n) => (
                <button key={n} type="button" aria-pressed={n === stage} className={n === stage ? 'on' : ''} onClick={() => setStage(n)}>
                  <Mini plant={{ species, stage: n }} w="100%" h={84} bare />
                  <span>{t(`core.stage.${n}`)}</span>
                </button>
              ))}
            </div>
            <div className="cd rw" style={{ marginTop: 16, background: 'var(--c2)' }}>
              <span className="tl bloom"><I.leaf /></span>
              <span className="g">
                <span className="mu sm">{t('plant.signature')}</span>
                <b>{t(`plant.${species}.milestone`)}</b>
              </span>
            </div>
          </div>
        </div>
      </Scr>
      <Hd title="" back={onBack} clear />
      <Foot><Button disabled={busy} data-testid="plant.confirm" onClick={onChoose}>{t('plant.confirm')}</Button></Foot>
    </>
  )
}
