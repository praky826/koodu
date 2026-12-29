/**
 * /g/:id/choose: which plant this courtyard grows. One is recommended, the rest are a tap
 * away, and leaving keeps the plant there is. Only the look changes: every stage, pot and
 * milestone stays (server/koodu/species.py).
 */
import { useLayoutEffect, useRef, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { api, type ApiError, type GroupType, type GroupWithMembers } from '../../api'
import { useT } from '../../i18n'
import { useLoad } from '../../live'
import { Button, toast } from '../../ui'
import { I } from '../../ui/icons'
import { BOTANICAL, GROWN, SPECIES, type Species } from '../../ui/plant/species'
import { Mini, PlantStage } from '../../ui/plant/stage'
import { Foot, Hd, Scr, useNewHeading, Wait } from '../../ui/screen'
import { useYardTime, YardBand } from '../../ui/Yard'
import { Pictured } from '../../screens/Pictured'
import { Steps } from '../courtyard/Steps'
import { Days } from './Days'
import './picker.css'

type Choice = { species: Species; chosen: boolean; recommended: Species; type: GroupType; may_choose: boolean }

export function Picker() {
  const t = useT()
  const navigate = useNavigate()
  const { id = '' } = useParams()
  const fresh = useSearchParams()[0].has('new')
  const group = useLoad<GroupWithMembers>(`/groups/${id}`)
  const choice = useLoad<Choice>(`/groups/${id}/plant/choice`)
  const [picked, setPicked] = useState<Species>()
  const [looking, setLooking] = useState<Species>()
  const [busy, setBusy] = useState(false)
  const mood = useYardTime()
  const looked = useNewHeading(looking)
  const { data } = choice
  const name = (s: Species) => t(`plant.${s}.name`)

  const steps = fresh ? <Steps n={3} /> : undefined
  // A new courtyard is made by now, so Back leads into it.
  const back = fresh ? () => navigate(`/g/${id}`, { replace: true }) : `/g/${id}/plant`
  if (!data || !group.data)
    return (
      <>
        <Hd title={t('plant.pick')} small={steps} back={back} />
        <Scr><Wait load={group.error || group.failed ? group : choice} heights={[240, 120, 120]} /></Scr>
      </>
    )
  if (!data.may_choose)
    return (
      <>
        <Hd title={t('plant.pick')} back={`/g/${id}/plant`} />
        <Scr pad="8px 20px 24px"><p>{t('plant.only_maker')}</p></Scr>
      </>
    )

  const on = picked ?? (data.chosen ? data.species : data.recommended)
  /** The plant they grow already: choosing it changes nothing. */
  const kept = !fresh && data.chosen && on === data.species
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
      <Pictured most={240} least={200} lap={24} title={t('plant.pick')} back={back}
        small={<>{t(fresh ? 'courtyard.tour_text' : 'plant.change_text')}{steps}</>}
        picture={(height) => (
          <YardBand className="entry-band" height={height} tall={Math.min(150, height - 70)} low={22} at="70%" mood={mood} plant={{ species: on, day: GROWN }}>
            {on === data.recommended && <span className="chip pick-fit">{t('plant.recommended', { type: t(`core.${data.type}`) })}</span>}
          </YardBand>
        )}>
        <div className="pick-name">
          <h1 ref={looked} tabIndex={-1} aria-live="polite">{name(on)}</h1>
          <Button variant="quiet" aria-label={t('plant.see_named', { plant: name(on) })} data-testid="plant.recommended" data-species={on} onClick={() => setLooking(on)}>{t('plant.see')}</Button>
        </div>
        <p>{t(`plant.${on}.why`)}</p>
        <Six on={on} onPick={setPicked} />
        <Button variant="quiet" style={{ marginTop: 8 }} data-testid="plant.surprise" onClick={surprise}><I.dice />{t('plant.surprise')}</Button>
      </Pictured>
      <Foot more={!kept && <Button variant="quiet" data-testid="plant.later" onClick={next}>{t(fresh ? 'plant.later' : 'plant.keep')}</Button>}>
        <Button disabled={busy} data-testid="plant.confirm" onClick={() => (kept ? next() : void confirm(on))}>{t(kept ? 'plant.keep' : 'plant.confirm')}</Button>
      </Foot>
    </>
  )
}

/** All six at once. Their names stand under them only if every one fits; the chosen one's is above. */
function Six({ on, onPick }: { on: Species; onPick: (species: Species) => void }) {
  const t = useT()
  const box = useRef<HTMLDivElement>(null)
  const [named, setNamed] = useState(true)
  useLayoutEffect(() => {
    const fit = () => setNamed([...box.current!.querySelectorAll('b')].every((b) => b.scrollWidth <= b.parentElement!.clientWidth - 8))
    fit()
    const watch = new ResizeObserver(fit)
    watch.observe(box.current!)
    void document.fonts?.ready.then(() => box.current && fit())
    return () => watch.disconnect()
  }, [t])
  return (
    <div ref={box} className={`pick-six ${named ? '' : 'plain'}`} role="group" aria-label={t('plant.pick')}>
      {SPECIES.map((s) => (
        <button key={s} type="button" aria-pressed={s === on} aria-label={t(`plant.${s}.name`)} data-testid={`plant.pick-${s}`} onClick={() => onPick(s)}>
          <Mini plant={{ species: s, day: GROWN }} w="100%" h={84} bare />
          <b aria-hidden="true">{t(`plant.${s}.name`)}</b>
          {s === on && <i aria-hidden="true"><I.chk /></i>}
        </button>
      ))}
    </div>
  )
}

/** One plant: its names, how it grows, all 30 days and what it does when it flourishes. */
function Look({ species, busy, onBack, onChoose }: { species: Species; busy: boolean; onBack: () => void; onChoose: () => void }) {
  const t = useT()
  const [day, setDay] = useState(GROWN)
  const heading = useRef<HTMLHeadingElement>(null)
  useLayoutEffect(() => heading.current?.focus(), [])
  const mood = useYardTime()
  return (
    <>
      <Pictured most={(page) => page * 0.46} least={190} keep={210} back={onBack}
        picture={(height) => <PlantStage plant={{ species, day }} mood={mood} height={`${height}px`} floor={0.82} clear={0.14} yard />}>
        <h1 ref={heading} tabIndex={-1}>{t(`plant.${species}.name`)}</h1>
        <p className="sm" lang="la"><i>{BOTANICAL[species]}</i></p>
        <p style={{ margin: '12px 0 20px', color: 'var(--ink)' }}>{t(`plant.${species}.growth`)}</p>
        <Days species={species} day={day} onPick={setDay} />
        <div className="cd rw" style={{ marginTop: 16 }}>
          <span className="tl"><I.leaf /></span>
          <span className="g">
            <span className="mu sm">{t('plant.signature')}</span>
            <b>{t(`plant.${species}.milestone`)}</b>
          </span>
        </div>
      </Pictured>
      <Foot><Button disabled={busy} data-testid="plant.confirm" onClick={onChoose}>{t('plant.confirm')}</Button></Foot>
    </>
  )
}
