import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { useLocation } from 'react-router-dom'
import { useMe } from '../../auth'
import { Controls } from './Controls'
import { Guide } from './Guide'
import { Label } from './Label'

export function Overlay() {
  const me = useMe()
  return me.is_demo ? <Sandbox timeZone={me.tz} /> : null
}

function Sandbox({ timeZone }: { timeZone: string }) {
  const { pathname } = useLocation()
  // The controls are at the end of Home's scroll area.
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
  const target = page?.querySelector(':scope > .z') ?? page
  return (
    <>
      <Label />
      <Guide />
      {pathname === '/' && target && createPortal(<Controls timeZone={timeZone} />, target)}
    </>
  )
}
