import { useEffect, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { useLocation } from 'react-router-dom'
import { useMe } from '../../auth'
import { Controls } from './Controls'
import { Label } from './Label'

export function Overlay() {
  const me = useMe()
  return me.is_demo ? <Sandbox timeZone={me.tz} /> : null
}

const WIDE = '(min-width: 1000px)'
const watchWidth = (listener: () => void) => {
  const query = matchMedia(WIDE)
  query.addEventListener('change', listener)
  return () => query.removeEventListener('change', listener)
}

function Sandbox({ timeZone }: { timeZone: string }) {
  const { pathname } = useLocation()
  const wide = useSyncExternalStore(watchWidth, () => matchMedia(WIDE).matches)
  // On a phone the controls are at the end of Home's scroll area.
  const [page, setPage] = useState<Element | null>(null)
  useEffect(() => {
    const main = document.querySelector('main')
    if (!main) return
    const find = () => setPage(main.querySelector(':scope > .scr') ?? main)
    find()
    const watch = new MutationObserver(find)
    watch.observe(main, { childList: true })
    return () => watch.disconnect()
  }, [pathname])
  const target = wide ? document.body : page
  return (
    <>
      <Label />
      {pathname === '/' && target && createPortal(<Controls timeZone={timeZone} beside={wide} />, target)}
    </>
  )
}
