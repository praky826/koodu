import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { matchPath, useLocation } from 'react-router-dom'
import { useMe } from '../../auth'
import { Controls } from './Controls'
import { Label } from './Label'

export function Overlay() {
  const me = useMe()
  return me.is_demo ? <Sandbox timeZone={me.tz} /> : null
}

function Sandbox({ timeZone }: { timeZone: string }) {
  const { pathname } = useLocation()
  // The controls belong at the foot of the page, as in the prototype.
  const [page, setPage] = useState<Element | null>(null)
  useEffect(() => setPage(document.querySelector('main')), [])
  const here = pathname === '/' || matchPath('/g/:id', pathname) !== null
  return (
    <>
      <Label />
      {here && page && createPortal(<Controls timeZone={timeZone} />, page)}
    </>
  )
}
