/**
 * On a laptop the app is shown inside a phone. The phone is a real 390 x 844 window (an
 * iframe of this same address), so what is seen is exactly what a phone gets. A button
 * switches to the full-width layout and back; the choice is kept in this browser.
 */
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { useT } from './i18n'
import './desk.css'

/** What it is, for someone who sees only the laptop, and a way onto their own phone. */
function Beside() {
  const t = useT()
  const [code, setCode] = useState('')
  const near = ['localhost', '127.0.0.1'].includes(location.hostname) // a phone cannot open that
  useEffect(() => {
    if (!near) void import('qrcode-generator').then(({ default: qrcode }) => {
      const made = qrcode(0, 'M')
      made.addData(`${location.origin}/`)
      made.make()
      setCode(made.createSvgTag({ cellSize: 4, margin: 8, scalable: true }))
    })
  }, [near])
  return (
    <div className="desk-beside" data-testid="desk.beside">
      <strong>Koodu</strong>
      <h1>{t('core.desk_title')}</h1>
      <p>{t('core.desk_text')}</p>
      {code && <div className="desk-code"><span role="img" aria-label={t('core.on_phone')} dangerouslySetInnerHTML={{ __html: code }} /><p>{t('core.on_phone')}</p></div>}
    </div>
  )
}

const WIDE = 'koodu_wide'
const W = 390
const H = 844
const EDGE = 12
const ROOM = 40
const laptop = matchMedia('(min-width: 700px) and (hover: hover) and (pointer: fine)')
const watch = (change: () => void) => {
  laptop.addEventListener('change', change)
  return () => laptop.removeEventListener('change', change)
}

export function Desk({ children }: { children: ReactNode }) {
  const t = useT()
  const onLaptop = useSyncExternalStore(watch, () => laptop.matches)
  const [wide, setWide] = useState(() => localStorage.getItem(WIDE) === '1')
  if (window.self !== window.top || !onLaptop) return children
  const change = () => {
    localStorage.setItem(WIDE, wide ? '0' : '1')
    setWide(!wide)
  }
  return (
    <>
      {wide ? children : <Phone />}
      <button type="button" className="desk-switch" data-testid="desk.switch" onClick={change}>
        {t(wide ? 'core.phone_view' : 'core.wide_view')}
      </button>
    </>
  )
}

function Phone() {
  const frame = useRef<HTMLIFrameElement>(null)
  const [start] = useState(() => location.pathname + location.search + location.hash)
  const [scale, setScale] = useState(1)
  useEffect(() => {
    const fit = () => setScale(Math.min(1, (innerHeight - ROOM) / (H + EDGE * 2)))
    fit()
    addEventListener('resize', fit)
    // The address bar follows the phone, so a refresh or a copied link keeps the place.
    const follow = setInterval(() => {
      const at = frame.current?.contentWindow?.location
      if (!at || at.origin !== location.origin) return
      const path = at.pathname + at.search + at.hash
      if (path !== location.pathname + location.search + location.hash) history.replaceState(null, '', path)
    }, 400)
    return () => {
      removeEventListener('resize', fit)
      clearInterval(follow)
    }
  }, [])
  return (
    <div className="desk">
      <Beside />
      <div style={{ width: (W + EDGE * 2) * scale, height: (H + EDGE * 2) * scale }}>
        <div className="desk-phone" style={{ transform: `scale(${scale})`, padding: EDGE }}>
          <iframe ref={frame} src={start} title="Koodu" width={W} height={H} allow="camera; microphone; autoplay; clipboard-write; clipboard-read; web-share" />
        </div>
      </div>
    </div>
  )
}
