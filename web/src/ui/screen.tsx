/** The prototype's screen pieces. */
import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ComponentProps, type CSSProperties, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import type { ApiError } from '../api'
import { getLang, useT } from '../i18n'
import { I } from './icons'
import { calmNow } from './motion'
import { usePhoto } from './people'
import { useWordAudio, type WordKind } from './Words'

// ---- "Larger" text, kept in this browser ----
const BIG = 'koodu_big'
const bigListeners = new Set<() => void>()
/** 1 normal, 2 larger, 3 largest. "1" was "larger" before there were three. */
export type TextSize = 1 | 2 | 3
export function setTextSize(size: TextSize) {
  localStorage.setItem(BIG, String(size - 1))
  bigListeners.forEach((listener) => listener())
}
export const useTextSize = (): TextSize =>
  useSyncExternalStore(
    (listener) => {
      bigListeners.add(listener)
      return () => bigListeners.delete(listener)
    },
    () => (localStorage.getItem(BIG) === '2' ? 3 : localStorage.getItem(BIG) === '1' ? 2 : 1),
  )

/** Back is where you came from; `to` only when this page was opened first (a link, a notice). */
export function useBack() {
  const navigate = useNavigate()
  return useCallback(
    (to: string) => ((window.history.state?.idx ?? 0) > 0 ? navigate(-1) : navigate(to, { replace: true })),
    [navigate],
  )
}

/** The page or dialog that a header or foot belongs to; what it measures is written there. */
const pageOf = (el: Element) => el.closest<HTMLElement>('dialog, .ui') ?? el.parentElement!

/** The header: back button, title, and something on the right. `small`: a line under the title.
 *  `over`: it lies on a picture, so the picture is darkened behind it. */
export function Hd({
  title,
  small,
  back,
  right,
  className = '',
  clear = false,
  over = false,
}: {
  title: ReactNode
  small?: ReactNode
  /** Where Back leads if this page was opened first, or what it does instead. */
  back?: string | (() => void)
  right?: ReactNode
  className?: string
  clear?: boolean
  over?: boolean
}) {
  const t = useT()
  const goBack = useBack()
  const box = useRef<HTMLDivElement>(null)
  // A long title takes two lines; the page then starts lower.
  useLayoutEffect(() => {
    const el = box.current!
    const page = pageOf(el)
    const watch = new ResizeObserver(() => page.style.setProperty('--head', `${el.offsetTop + el.offsetHeight}px`))
    watch.observe(el)
    return () => {
      watch.disconnect()
      page.style.removeProperty('--head')
    }
  }, [])
  return (
    <div ref={box} className={`hd ${clear || over ? '' : 'top'} ${over ? 'over' : ''} ${className}`}>
      {back !== undefined && (
        <button type="button" className="rd" aria-label={t('ui.common.back')} onClick={() => (typeof back === 'string' ? goBack(back) : back())}>
          <I.back />
        </button>
      )}
      <h2 className="g">{title}{small && <small>{small}</small>}</h2>
      {right}
    </div>
  )
}

/** The title of one of the four places, at the same height as the title beside a Back button. */
export function Top({ title, className = '', children }: { title: ReactNode; className?: string; children?: ReactNode }) {
  return (
    <div className={`page-top ${className}`}>
      <h1 className="g">{title}</h1>
      {children}
    </div>
  )
}

/**
 * The scrolling part, under the header and with room for the foot. `top` counts from a 46px
 * status bar. With top={0}, write the top padding as calc(var(--sb) + Npx).
 * `pad`: do not count the foot in it, only what the page itself wants.
 */
export function Scr({
  top = 108,
  pad = '0 20px 30px',
  className = '',
  style,
  children,
  onScroll,
  ...props
}: ComponentProps<'div'> & { top?: number; pad?: string }) {
  return (
    <div
      {...props}
      className={`scr ${className}`}
      style={{ top: top >= 46 ? `max(calc(var(--sb) + ${top - 46}px), var(--head, 0px))` : top, padding: pad, scrollPaddingBottom: 'calc(var(--foot, 0px) + 16px)', ...style }}
      onScroll={(event) => {
        event.currentTarget.parentElement?.toggleAttribute('data-scrolled', event.currentTarget.scrollTop > 4)
        onScroll?.(event)
      }}
    >
      <div className="z">{children}</div>
      <div className="foot-slot" />
      <div className="foot-room" />
    </div>
  )
}

/** What can be seen of the window: less when the keyboard is up. */
const seen = () => window.visualViewport?.height ?? window.innerHeight
/** A foot may take a third of that; one that needs more is not held in place. */
export const footFits = (height: number) => height <= Math.max(120, seen() / 3)
export function useSeen(run: () => void) {
  const latest = useRef(run)
  latest.current = run
  useEffect(() => {
    const view = window.visualViewport
    const change = () => latest.current()
    view?.addEventListener('resize', change)
    window.addEventListener('resize', change)
    return () => {
      view?.removeEventListener('resize', change)
      window.removeEventListener('resize', change)
    }
  }, [])
}

/**
 * The fixed foot, for the one main button. `more`: lesser buttons; they are the first to move to
 * the end of the page when there is little room (large text, a small phone, the keyboard), and
 * then the whole foot does. `plain`: nothing behind it. `over`: on a picture.
 */
export function Foot({ plain = false, over = false, className = '', style, more, children }: { plain?: boolean; over?: boolean; className?: string; style?: CSSProperties; more?: ReactNode; children: ReactNode }) {
  const here = useRef<HTMLSpanElement>(null)
  const main = useRef<HTMLDivElement>(null)
  const rest = useRef<HTMLDivElement>(null)
  const [slot, setSlot] = useState<Element | null>(null)
  const [held, setHeld] = useState<'all' | 'main' | 'none'>('all')
  const measure = useCallback(() => {
    const page = pageOf(here.current!)
    const a = main.current?.offsetHeight ?? 0
    const b = rest.current?.offsetHeight ?? 0
    const pads = 26
    const next = !slot || footFits(a + b + pads) ? 'all' : footFits(a + pads) ? 'main' : 'none'
    setHeld(next)
    const box = here.current!.nextElementSibling as HTMLElement | null
    page.style.setProperty('--foot', next === 'none' || !box?.classList.contains('ft') ? '0px' : `${box.offsetHeight}px`)
    // The keyboard lies over the page: the foot stands on it.
    const view = window.visualViewport
    page.style.setProperty('--kb', `${!view || view.scale > 1.01 ? 0 : Math.max(0, Math.round(window.innerHeight - view.height - view.offsetTop))}px`)
  }, [slot])
  useLayoutEffect(() => {
    setSlot(pageOf(here.current!).querySelector('.foot-slot'))
  }, [])
  useLayoutEffect(() => {
    const watch = new ResizeObserver(measure)
    if (main.current) watch.observe(main.current)
    if (rest.current) watch.observe(rest.current)
    measure()
    return () => watch.disconnect()
  }, [measure, held, !!more]) // eslint-disable-line react-hooks/exhaustive-deps
  useSeen(measure)
  useEffect(() => {
    const page = pageOf(here.current!)
    return () => {
      page.style.removeProperty('--foot')
      page.style.removeProperty('--kb')
    }
  }, [])
  const first = <div ref={main} className="ft-in">{children}</div>
  const second = more ? <div ref={rest} className="ft-in" style={{ paddingTop: 4 }}>{more}</div> : null
  return (
    <>
      <span ref={here} hidden />
      {held !== 'none' && (
        <div className={`abs ft ${plain ? 'plain' : ''} ${over ? 'over' : ''} ${className}`} style={style}>
          {first}
          {held === 'all' && second}
        </div>
      )}
      {slot && held === 'none' && createPortal(first, slot)}
      {slot && held !== 'all' && second && createPortal(second, slot)}
    </>
  )
}

/** Nothing to show: it is not there for this person (`error`), or it could not be fetched. */
export function Missing({ error, retry }: { error?: ApiError; retry?: () => unknown }) {
  const t = useT()
  const navigate = useNavigate()
  return (
    <div className="missing" role="alert" data-testid={error ? 'missing.gone' : 'missing.failed'}>
      <I.leaf />
      <p>{t(error?.messageKey ?? 'errors.unavailable')}</p>
      {error ? (
        <button type="button" className="bt b2" onClick={() => navigate('/', { replace: true })}>{t('moments.go_home')}</button>
      ) : (
        retry && <button type="button" className="bt b2" data-testid="missing.again" onClick={() => void retry()}>{t('quest.again')}</button>
      )}
    </div>
  )
}

/** While a page has no data yet: nothing for a moment, then quiet shapes, or what went wrong.
 *  `load`: what useLoad gave. `heights`: the shapes. */
export function Wait({ load, heights = [92, 92, 92] }: { load: { error?: ApiError; failed?: boolean; reload: () => unknown }; heights?: number[] }) {
  const [late, setLate] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setLate(true), 300)
    return () => clearTimeout(timer)
  }, [])
  if (load.error || load.failed) return <Missing error={load.error} retry={load.reload} />
  return <div aria-busy="true">{late && heights.map((height, n) => <div key={n} className="skel" style={{ minHeight: height }} />)}</div>
}

/** A row that scrolls sideways: an edge that has more fades. */
function useEdges(box: { current: HTMLElement | null }) {
  useEffect(() => {
    const row = box.current!
    const look = () => {
      const at = Math.abs(row.scrollLeft)
      row.classList.toggle('fade-start', at > 4)
      row.classList.toggle('fade-end', at + row.clientWidth < row.scrollWidth - 4)
    }
    look()
    row.addEventListener('scroll', look, { passive: true })
    const watch = new ResizeObserver(look)
    watch.observe(row)
    for (const child of row.children) watch.observe(child)
    return () => {
      row.removeEventListener('scroll', look)
      watch.disconnect()
    }
  })
}
export function Strip({ className = '', children, ...props }: ComponentProps<'div'>) {
  const box = useRef<HTMLDivElement>(null)
  useEdges(box)
  return <div {...props} ref={box} className={`strip ${className}`}>{children}</div>
}

/** One view of several. The chosen one is always in sight. */
export function Tabs<T extends string>({ value, options, onPick, label, className = '' }: {
  value: T
  options: { key: T; label: ReactNode; testid?: string }[]
  onPick: (key: T) => void
  label: string
  className?: string
}) {
  const box = useRef<HTMLDivElement>(null)
  useEdges(box)
  const first = useRef(true)
  useEffect(() => {
    const row = box.current!
    const on = row.querySelector<HTMLElement>('[aria-pressed=true]')
    if (on) row.scrollTo({ left: on.offsetLeft - (row.clientWidth - on.offsetWidth) / 2, behavior: first.current || calmNow() ? 'auto' : 'smooth' })
    first.current = false
  }, [value, options.length])
  return (
    <div ref={box} className={`tabs ${className}`} role="group" aria-label={label} style={{ position: 'relative' }}>
      {options.map((one) => (
        <button key={one.key} type="button" aria-pressed={one.key === value} data-testid={one.testid} onClick={() => onPick(one.key)}>{one.label}</button>
      ))}
    </div>
  )
}

/** The size of the words, for the whole app: the letter A, three times. */
export function SizeOfText() {
  const t = useT()
  const now = useTextSize()
  return (
    <div className="sg aaa" role="group" aria-label={t('ui.settings.text_size')}>
      {(['ui.settings.normal', 'ui.settings.larger', 'you.largest'] as const).map((key, n) => (
        <button key={key} type="button" aria-pressed={now === n + 1} aria-label={t(key)} title={t(key)} data-testid={`you.size-${n + 1}`} onClick={() => setTextSize((n + 1) as TextSize)}>A</button>
      ))}
    </div>
  )
}

/** When a screen changes what it shows, its new heading takes the focus and is read out.
 *  Put the ref on a heading with tabIndex={-1}; `key` changes with the content. */
export function useNewHeading<T extends HTMLElement = HTMLHeadingElement>(key: unknown) {
  const heading = useRef<T>(null)
  const was = useRef(key)
  useEffect(() => {
    if (was.current === key) return
    was.current = key
    heading.current?.focus()
  }, [key])
  return heading
}

/** A row that opens something (the prototype's row()). */
export function Li({
  icon,
  title,
  sub,
  extra,
  to,
  onClick,
  testid,
}: {
  icon?: ReactNode
  title: ReactNode
  sub?: ReactNode
  extra?: ReactNode
  to?: string
  onClick?: () => void
  testid?: string
}) {
  const navigate = useNavigate()
  return (
    <button type="button" className="li" data-testid={testid} onClick={() => (to ? navigate(to) : onClick?.())}>
      {icon}
      <span className="g">
        <b>{title}</b>
        {sub !== undefined && <span className="mu sm">{sub}</span>}
        {extra}
      </span>
      <span className="go">
        <I.go />
      </span>
    </button>
  )
}

const FACES = ['#ee9468', '#d9c08a', '#8fc2d8', '#cfe8a6', '#d3b0ec', '#e6b98a']
/** One person, one colour, on every screen. */
export const faceOf = (name: string) => FACES[[...name].reduce((n, c) => (n * 10 + c.codePointAt(0)!) % 1009, 5) % FACES.length]

/** Says plainly that what is beside it was not made by the real AI. */
export function Sample({ source, children }: { source?: string | null; children?: ReactNode }) {
  const t = useT()
  if (source !== 'fake') return null
  return <span className="sample">{children ?? t('ui.sample')}</span>
}

/** Their photo, or two letters, in a circle. Decoration only: write the name beside it.
 *  `src`: a picture of someone without an account. */
export function Av({ name, id, src, size = 48 }: { name: string; id?: string; src?: string; size?: number }) {
  const t = useT()
  const known = usePhoto(id)
  const photo = src ?? known
  if (photo) return <img className="av" src={photo} alt="" style={{ width: size, height: size, objectFit: 'cover' }} />
  const letters =
    name === 'You' || name === t('ui.common.you')
      ? t('ui.common.me')
      : [...new Intl.Segmenter().segment(name.trim())].slice(0, 2).map((s) => s.segment).join('')
  return (
    <span className="av" style={{ width: size, height: size, fontSize: size * 0.4, background: faceOf(name) }} aria-hidden="true">
      {letters}
    </span>
  )
}

/** Reads the text aloud: Bulbul's voice from the server, else the browser's. */
export function Listen({ text, kind, id, color = 'var(--go)' }: { text: string; kind: WordKind; id: string; color?: string }) {
  const t = useT()
  const sound = useWordAudio(kind, id)
  return (
    <button
      type="button"
      className="rd"
      aria-label={t('ui.common.read_aloud')}
      aria-pressed={sound.playing}
      style={{ color }}
      onClick={() => sound.play(text, getLang())}
    >
      <I.snd />
    </button>
  )
}

/** A voice note's play button, wave and length. A number is seconds. */
export function NoteBar({ len, playing, onToggle, label }: { len: string | number; playing: boolean; onToggle: () => void; label: string }) {
  return (
    <div className={`note ${playing ? 'playing' : ''}`}>
      <button type="button" aria-label={label} onClick={onToggle}>
        {playing ? <I.x /> : <I.play />}
      </button>
      <span className="wv" aria-hidden="true">
        {Array.from({ length: 26 }, (_, i) => (
          <i key={i} style={{ height: 10 + ((i * 37) % 29), animationDelay: `${(i % 7) * 0.08}s` }} />
        ))}
      </span>
      <span>{typeof len === 'number' ? `${Math.floor(len / 60)}:${String(Math.floor(len % 60)).padStart(2, '0')}` : len}</span>
    </div>
  )
}

/** One choice of several. */
export function Op({
  on,
  onClick,
  right,
  testid,
  children,
}: {
  on: boolean
  onClick: () => void
  right?: ReactNode
  testid?: string
  children: ReactNode
}) {
  return (
    <button type="button" className={`op ${on ? 'on' : ''}`} aria-pressed={on} data-testid={testid} onClick={onClick}>
      <i />
      <span className="g">{children}</span>
      {right}
    </button>
  )
}

