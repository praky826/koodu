/** The guide of the demo: the question it opens with, the card that leads on, and the end. */
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useLocation, useNavigate } from 'react-router-dom'
import { api, ApiError, type Group } from '../../api'
import { useMe } from '../../auth'
import { useT } from '../../i18n'
import { useLoad } from '../../live'
import { Button, toast } from '../../ui'
import { I } from '../../ui/icons'
import { Av } from '../../ui/screen'
import { AiHere, AiSheet } from './Sarvam'
import { $, guide, PLANS, STOPS, useGuide, type Mode, type Where } from './stops'

const LOOK_MS = 250
const LOST_MS = 2500 // this long without what a step needs, and it starts over

export function Guide() {
  const me = useMe()
  const { pathname } = useLocation()
  const where = useGuide()
  const { data: groups } = useLoad<Group[]>('/groups')
  const g = groups?.find((group) => group.has_elder)?.id
  useEffect(() => guide.own(me.id), [me.id])
  if (!g || where.me !== me.id || pathname === '/language') return null
  if (where.mode === 'ask') return pathname === '/' ? <Start g={g} /> : null
  if (where.mode === 'end') return <End g={g} />
  if (where.mode === 'off') return <AiSheet key={pathname} />
  return <Card key={`${where.stop} ${where.step}`} g={g} where={where} />
}

/** To the start of a stop, wherever the visitor is. */
function useGoTo(g: string) {
  const navigate = useNavigate()
  return (mode: Mode, stop: string, change: Partial<Where> = {}) => {
    const steps = STOPS.find((one) => one.id === stop)!.steps
    // Someone who came for the call alone goes straight to her page.
    const step = mode === 'call' ? steps.findIndex((one) => one.id === 'play') : 0
    guide.quiet()
    $('[data-testid="calls.leave"], [data-testid="calls.cancel"]')?.click()
    guide.set({ mode, plan: mode, stop, step, small: false, ...change })
    navigate(steps[step].path(g))
  }
}

function Panel({ title, text, onClose, children, testid }: { title: string; text: string; onClose: () => void; children: React.ReactNode; testid: string }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal()
  }, [])
  return (
    <dialog ref={dialog} className="layer under" aria-label={title} onCancel={(event) => { event.preventDefault(); onClose() }}>
      <div className="panel st" data-testid={testid}>
        <h2>{title}</h2>
        <p>{text}</p>
        {children}
      </div>
    </dialog>
  )
}

function Start({ g }: { g: string }) {
  const t = useT()
  const goTo = useGoTo(g)
  const alone = () => guide.set({ mode: 'off' })
  return (
    <Panel title={t('demo.ask')} text={t('demo.ask_text')} onClose={alone} testid="guide.start">
      <Button data-testid="guide.full" onClick={() => goTo('full', 'courtyard', { seen: [] })}>{t('demo.around')}</Button>
      <Button variant="ghost" data-testid="guide.short" onClick={() => goTo('short', 'courtyard', { seen: [] })}>{t('demo.best')}</Button>
      <Button variant="ghost" data-testid="guide.call" onClick={() => goTo('call', 'call', { seen: [] })}><I.call />{t('demo.grandma')}</Button>
      <Button variant="quiet" data-testid="guide.alone" onClick={alone}>{t('demo.alone')}</Button>
    </Panel>
  )
}

function End({ g }: { g: string }) {
  const t = useT()
  const navigate = useNavigate()
  const goTo = useGoTo(g)
  const { seen } = useGuide()
  const left = PLANS.full!.find((stop) => !seen.includes(stop))
  const off = () => guide.set({ mode: 'off' })
  const mine = async () => {
    try {
      await api('POST', '/auth/signout')
      guide.forget()
      navigate('/', { replace: true })
    } catch (problem) {
      toast(t((problem as ApiError).messageKey))
    }
  }
  return (
    <Panel title={t('demo.end')} text={t('demo.end_text')} onClose={off} testid="guide.end">
      <Button data-testid="guide.mine" onClick={() => void mine()}>{t('demo.mine')}</Button>
      {left && <Button variant="ghost" data-testid="guide.rest" onClick={() => goTo('full', left)}>{t('demo.rest')}</Button>}
      <Button variant="ghost" data-testid="guide.again" onClick={() => goTo('call', 'call')}><I.call />{t('demo.again')}</Button>
      <Button variant="quiet" data-testid="guide.keep" onClick={off}>{t('demo.keep')}</Button>
    </Panel>
  )
}

type Look = { host: Element | null; box?: { x: number; y: number; w: number; h: number }; high: boolean; gone?: boolean }

function Card({ g, where }: { g: string; where: Where }) {
  const t = useT()
  const navigate = useNavigate()
  const goTo = useGoTo(g)
  const stop = STOPS.find((one) => one.id === where.stop)!
  const step = stop.steps[where.step]
  const plan = PLANS[where.plan]!
  const n = plan.indexOf(stop.id)
  const css = step.target?.(g)
  const [look, setLook] = useState<Look>({ host: null, high: false })
  const [open, setOpen] = useState<'stops' | 'ai'>()
  const [busy, setBusy] = useState(false)

  const seen = [...new Set([...where.seen, stop.id])]
  const nextStop = (done: boolean) => {
    const next = plan[n + 1]
    const change = { seen: done ? seen : where.seen }
    if (next) goTo(where.plan, next, change)
    else guide.set({ mode: 'end', ...change })
  }
  const nextStep = () => {
    if (where.step + 1 < stop.steps.length) guide.set({ step: where.step + 1 })
    else nextStop(true)
  }
  const latest = useRef(nextStep)
  latest.current = nextStep

  // Koodu has something to tell her every time a visitor comes to ring her.
  useEffect(() => {
    if (step.id === 'play') void api('POST', '/demo/call-again').catch(() => {})
  }, [step.id])

  useEffect(() => {
    let over = false
    let lost = 0
    const began = Date.now()
    let shown: Element | undefined
    const see = () => {
      if (over) return
      if (step.done?.()) {
        over = true
        return latest.current()
      }
      if (step.needs && !$(step.needs)) {
        lost ||= Date.now()
        if (Date.now() - lost > LOST_MS) {
          over = true
          return guide.set({ step: stop.steps.findIndex((one) => one.id === step.from) })
        }
      } else lost = 0
      // An open dialog makes everything outside it dead, so the card moves into it.
      const host = [...document.querySelectorAll('dialog[open]')].at(-1) ?? document.querySelector('.ph')
      const found = css ? $(css) : undefined
      const target = found && host?.contains(found) ? found : undefined
      if (target && target !== shown) {
        shown = target
        target.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
      }
      const r = target?.getBoundingClientRect()
      const box = r && { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }
      const high = step.pages || (box ? box.y + box.h / 2 > innerHeight / 2 : !!host?.matches('dialog'))
      const gone = !target && Date.now() - began > LOST_MS
      setLook((was) => (was.host === host && was.high === high && was.gone === gone && JSON.stringify(was.box) === JSON.stringify(box) ? was : { host, box, high, gone }))
    }
    see()
    const timer = setInterval(see, LOOK_MS)
    addEventListener('scroll', see, true)
    addEventListener('resize', see)
    return () => {
      over = true
      clearInterval(timer)
      removeEventListener('scroll', see, true)
      removeEventListener('resize', see)
    }
  }, [step, stop, css])

  const forward = async () => {
    if (!step.advance) return nextStep()
    setBusy(true)
    try {
      await api('POST', '/demo/advance', { to: step.advance })
      navigate(stop.steps[where.step + 1].path(g)) // first: the next step looks at where it is
      nextStep()
    } catch (problem) {
      toast(t((problem as ApiError).messageKey))
      setBusy(false)
    }
  }
  // On the right page, what it points at may still be loading, or may not be there at all.
  const there = location.pathname === step.path(g).split('?')[0]
  const show = () => (css && look.box ? $(css)?.click() : there ? nextStep() : navigate(step.path(g)))

  if (!look.host) return null
  if (where.small)
    return createPortal(
      <button type="button" className={`guide-pill ${look.high ? 'high' : ''}`} data-testid="guide.back" onClick={() => guide.set({ small: false })}>
        <I.leaf />{t('demo.back')}
      </button>,
      look.host,
    )
  return createPortal(
    <>
      {look.box && !step.pages && (
        <span className="guide-ring" aria-hidden="true" style={{ left: look.box.x - 6, top: look.box.y - 6, width: look.box.w + 12, height: look.box.h + 12 }} />
      )}
      <section className={`guide ${look.high ? 'high' : ''}`} aria-label={t('demo.guide')} data-testid="guide.card" data-step={step.id}>
        <div className="rw">
          {step.paati && <Av name="Kamala Paati" size={40} />}
          <span className="g">
            <span className="sm mu">{plan.length > 1 ? t('demo.step', { n: n + 1, all: plan.length }) : t('demo.guide')}</span>
            <b>{t(step.paati ? 'demo.you_paati' : `demo.g_${stop.id}`)}</b>
          </span>
          {plan.length > 1 && (
            <button type="button" className="guide-x" aria-label={t('demo.all')} aria-expanded={open === 'stops'} data-testid="guide.list" onClick={() => setOpen(open === 'stops' ? undefined : 'stops')}><I.book /></button>
          )}
          <button type="button" className="guide-x" aria-label={t('demo.hide')} data-testid="guide.hide" onClick={() => guide.set({ small: true })}><I.x /></button>
        </div>
        {open === 'stops' ? (
          <ol className="guide-list">
            {plan.map((one) => (
              <li key={one}>
                <button type="button" aria-current={one === stop.id ? 'step' : undefined} data-testid={`guide.stop-${one}`}
                  onClick={() => { setOpen(undefined); goTo(where.plan, one) }}>
                  <span className="g">{t(`demo.g_${one}`)}</span>
                  {where.seen.includes(one) && <I.chk />}
                </button>
              </li>
            ))}
          </ol>
        ) : (
          <>
            {open === 'ai' ? <AiHere stop={stop.id} /> : <p aria-live="polite">{t(`demo.s_${step.id}`)}</p>}
            <div className="rw guide-do">
              {step.done ? (
                (look.box || !look.host.matches('dialog')) && (
                  <Button data-testid="guide.show" disabled={!look.box && there && !look.gone} onClick={show}>
                    {t(step.pages ? 'demo.next' : look.box || (there && !look.gone) ? 'demo.show' : there ? 'demo.next' : 'demo.go')}
                  </Button>
                )
              ) : (
                <Button data-testid="guide.next" disabled={busy} onClick={() => void forward()}>
                  {t(step.advance ? (step.advance === 'saturday' ? 'demo.to_saturday' : 'demo.tomorrow') : 'demo.next')}
                </Button>
              )}
              <Button variant="quiet" data-testid="guide.skip" onClick={() => nextStop(false)}>{t('demo.skip')}</Button>
              <button type="button" className="bt guide-ai" aria-expanded={open === 'ai'} data-testid="guide.ai" onClick={() => setOpen(open === 'ai' ? undefined : 'ai')}>Sarvam AI</button>
            </div>
          </>
        )}
      </section>
    </>,
    look.host,
  )
}
