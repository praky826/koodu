/** The drawn status bar of the phone on wide windows. Real phones draw their own. */
import { useAuth } from '../auth'
import { useSync } from '../live'
import { setAppNow } from '../tulsi'

export function StatusBar({ now, tz }: { now?: string; tz?: string }) {
  const parts = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: tz }).formatToParts(
    now ? new Date(now) : new Date(),
  )
  const time = parts.filter((p) => p.type !== 'dayPeriod').map((p) => p.value).join('').trim()
  return (
    <div className="sb" aria-hidden="true">
      <span>{time}</span>
      <i />
    </div>
  )
}

/** With the app's own time. Layers over the whole screen draw it again. */
export function SignedInBar() {
  const { me } = useAuth()
  const now = useSync()?.world.now
  setAppNow(now)
  return <StatusBar now={now} tz={me?.tz} />
}
