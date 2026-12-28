/**
 * The garden behind the plant on a courtyard's own screen, in the light of the hour on this
 * device: a soft morning, a clear day, a warm evening and a starry night. It is always the same
 * garden; only the light changes, a little every minute, and it falls on the plant and its pot
 * too. Nothing outside the scene changes, and nothing about the hour is sent anywhere.
 */
import { useEffect, useState, type CSSProperties } from 'react'
import './garden.css'

const TIMES = ['night', 'morning', 'day', 'evening'] as const
type Time = (typeof TIMES)[number]

/** From the first hour to the second it is fully that time. In between, two of them mix. */
const HOURS: [Time, number, number][] = [
  ['night', 0, 4.75],
  ['morning', 6.25, 7.5],
  ['day', 9.25, 15.75],
  ['evening', 17.5, 18.5],
  ['night', 20, 24],
]
/** The light on the plant, how bright and how warm, and the colour of the ledge it stands on. */
const LIGHT: Record<Time, { bright: number; warm: number; ledge: [number, number, number] }> = {
  night: { bright: 0.86, warm: 0, ledge: [20, 39, 40] },
  morning: { bright: 0.98, warm: 0.07, ledge: [43, 56, 43] },
  day: { bright: 1.03, warm: 0, ledge: [36, 68, 51] },
  evening: { bright: 0.95, warm: 0.14, ledge: [52, 50, 34] },
}

/** `?time=18:30` shows that hour until the page is loaded again, to look at the light. */
const [, askedHour, askedMinute] = /^(\d{1,2}):(\d{2})$/.exec(new URLSearchParams(location.search).get('time') ?? '') ?? []
const hourNow = () => {
  if (askedHour) return (Number(askedHour) % 24) + Number(askedMinute) / 60
  const now = new Date()
  return now.getHours() + now.getMinutes() / 60
}

/** The two times this hour lies between, and how far it is from the first to the second. */
function timesAt(hour: number): { from: Time; to: Time; k: number } {
  const next = HOURS.findIndex(([, , end]) => hour <= end)
  const [to, start] = HOURS[next]
  if (hour >= start) return { from: to, to, k: 1 }
  const [from, , end] = HOURS[next - 1]
  const k = (hour - end) / (start - end)
  return { from, to, k: k * k * (3 - 2 * k) }
}

/** The light of this minute, as variables for garden.css. */
function lightNow() {
  const { from, to, k } = timesAt(hourNow())
  const mix = (a: number, b: number) => a + (b - a) * k
  const share = (time: Time) => (time === to ? k : time === from ? 1 - k : 0)
  // Each is gone before the next one comes, so there is never more than one sun or moon.
  const alone = (time: Time) => Math.max(0, share(time) * 2 - 1)
  // The pictures lie on one another in the order of TIMES, night undermost. The upper one of the
  // two comes or goes over the lower one, so that there is never a gap between them.
  const upper = TIMES.indexOf(to) > TIMES.indexOf(from) ? to : from
  const cover = (time: Time) => (time === upper ? share(time) : time === from || time === to ? 1 : 0)
  const [a, b] = [LIGHT[from], LIGHT[to]]
  return {
    '--morning': cover('morning'),
    '--day': cover('day'),
    '--evening': cover('evening'),
    '--stars': share('night'),
    '--moon': alone('night'),
    '--rise': alone('morning'),
    '--high': alone('day'),
    '--set': alone('evening'),
    '--bright': mix(a.bright, b.bright),
    '--warm': mix(a.warm, b.warm),
    '--ledge': `rgb(${a.ledge.map((v, i) => Math.round(mix(v, b.ledge[i]))).join(' ')})`,
  } as CSSProperties
}

/** Follows the clock, also when the phone is picked up again. */
export function useDaylight(on: boolean) {
  const [light, setLight] = useState(lightNow)
  useEffect(() => {
    if (!on) return
    const now = () => document.hidden || setLight(lightNow())
    const timer = setInterval(now, 60_000)
    document.addEventListener('visibilitychange', now)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', now)
    }
  }, [on])
  return on ? light : undefined
}

export const Garden = () => (
  <div className="garden" aria-hidden="true">
    <i className="at-night" />
    <i className="at-morning" />
    <i className="at-day" />
    <i className="at-evening" />
    <i className="moon" />
    <i className="sun rise" />
    <i className="sun high" />
    <i className="sun set" />
    <i className="stars" />
    <i className="stars two" />
    <span className="flies"><i /><i /><i /><i /><i /></span>
  </div>
)
