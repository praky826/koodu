/** 4 pm, next day and Saturday. Only this sandbox's clock moves. */
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { api, ApiError, type Sync } from '../../api'
import { emit } from '../../bus'
import { getLang, useT } from '../../i18n'
import { useSync } from '../../live'
import { Button, toast } from '../../ui'
import { guide, useGuide } from './stops'
import { Nudge } from './Nudge'

/** If the app's own clock has not caught up by now, go on anyway. */
const CATCH_UP_MS = 3000

export function Controls({ timeZone }: { timeZone: string }) {
  const t = useT()
  const now = useSync()?.world.now
  const { mode } = useGuide()
  const [busy, setBusy] = useState(false)
  // The lock screen, and the sample time it waits for.
  const [lock, setLock] = useState<{ since?: number; ready: boolean }>()
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])

  const advance = async (to: 'four_pm' | 'next_day' | 'saturday') => {
    setBusy(true)
    // The lock screen is up first, so the app does not open its own 4 pm camera (R23).
    if (to === 'four_pm') setLock({ ready: false })
    try {
      const sync = await api<Sync>('POST', '/demo/advance', { to })
      if (to === 'four_pm') {
        setLock((l) => l && { ...l, since: Date.parse(sync.world.now) })
        timer.current = setTimeout(() => setLock((l) => l && { ...l, ready: true }), CATCH_UP_MS)
      }
    } catch (problem) {
      setLock(undefined)
      toast(t((problem as ApiError).messageKey))
    }
    setBusy(false)
  }

  const caughtUp = lock?.since !== undefined && now !== undefined && Date.parse(now) >= lock.since
  const time =
    now &&
    new Intl.DateTimeFormat(getLang() === 'od' ? 'or' : getLang(), {
      timeZone,
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      hour: 'numeric',
      minute: '2-digit',
    }).format(new Date(now))

  return (
    <section className="demo-controls" aria-label={t('demo.controls')}>
      <h2>{t('demo.controls')}</h2>
      {time && <p>{t('demo.now', { time })}</p>}
      <div>
        {(['four_pm', 'next_day', 'saturday'] as const).map((to) => (
          <Button key={to} variant="ghost" data-testid={`demo.${to}`} disabled={busy} onClick={() => void advance(to)}>
            {t(`demo.${to}`)}
          </Button>
        ))}
      </div>
      {mode === 'off' && (
        <Button variant="ghost" data-testid="demo.guide" onClick={() => guide.set({ mode: 'ask' })}>{t('demo.around')}</Button>
      )}
      {/* Always inside the phone, wherever the controls are. */}
      {lock &&
        createPortal(
          <Nudge
            ready={lock.ready || caughtUp}
            onOpen={() => {
              setLock(undefined)
              emit('open_camera', { ritual: true })
            }}
            onClose={() => setLock(undefined)}
          />,
          document.querySelector('.ph') ?? document.body,
        )}
    </section>
  )
}
