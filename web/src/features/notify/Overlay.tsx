/**
 * Over every screen: the permission question, the 4 pm camera for an open app (R23) and
 * the screen a tapped notification asks for. Skipping the camera records nothing on the
 * server; this browser only remembers that today's was shown.
 */
import { useEffect, useRef } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { api } from '../../api'
import { useMe } from '../../auth'
import { emit } from '../../bus'
import { useSync } from '../../live'
import { Ask } from './Ask'
import { subscribe, supported } from './push'

const CHECK_MS = 5000
const SHOWN = 'koodu_chai'
const BUSY = ['/camera', '/moments/new', '/memories/new', '/language', '/setup']

/** The date and minutes past midnight of that moment in the person's timezone. */
function local(now: number, timeZone: string) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now)
  const get = (type: string) => parts.find((p) => p.type === type)!.value
  return {
    date: `${get('year')}-${get('month')}-${get('day')}`,
    minutes: Number(get('hour')) * 60 + Number(get('minute')),
  }
}

function useFourOClock() {
  const me = useMe()
  const world = useSync()?.world
  const { pathname, search } = useLocation()
  // The server's time is the only one that counts; it runs on between polls.
  const clock = useRef<{ server: number; at: number }>(undefined)
  const here = useRef({ pathname, search })
  here.current = { pathname, search }

  useEffect(() => {
    if (world) clock.current = { server: Date.parse(world.now), at: performance.now() }
  }, [world])

  useEffect(() => {
    let stopped = false
    const check = async () => {
      if (!clock.current) return
      const { server, at } = clock.current
      const { date, minutes } = local(server + performance.now() - at, me.tz)
      if (minutes < 16 * 60 || minutes > 16 * 60 + 30) return
      const today = `${me.id} ${date}`
      if (localStorage.getItem(SHOWN) === today) return
      const { pathname, search } = here.current
      if (pathname === '/camera' && search.includes('ritual=1')) return localStorage.setItem(SHOWN, today)
      // Never over a call, an open photo or something being typed.
      if (BUSY.includes(pathname) || document.querySelector('dialog[open]')) return
      if (document.activeElement?.matches('input, textarea')) return
      const prefs = await api<{ chai: boolean }>('GET', '/push/prefs').catch(() => null)
      if (stopped || !prefs?.chai || localStorage.getItem(SHOWN) === today) return
      localStorage.setItem(SHOWN, today)
      emit('open_camera', { ritual: true })
    }
    void check()
    const timer = setInterval(() => void check(), CHECK_MS)
    return () => {
      stopped = true
      clearInterval(timer)
    }
  }, [me.id, me.tz, world, pathname])
}

export function Overlay() {
  const me = useMe()
  const navigate = useNavigate()
  useFourOClock()

  useEffect(() => {
    if (supported() && Notification.permission === 'granted') void subscribe().catch(() => {})
  }, [me.id])

  useEffect(() => {
    if (!('serviceWorker' in navigator)) return
    const open = (event: MessageEvent) => {
      if (event.data?.type === 'koodu_open') navigate(event.data.url)
    }
    navigator.serviceWorker.addEventListener('message', open)
    navigator.serviceWorker.startMessages()
    return () => navigator.serviceWorker.removeEventListener('message', open)
  }, [navigate])

  return <Ask />
}
