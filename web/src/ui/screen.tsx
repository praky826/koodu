/** The prototype's screen pieces. */
import { useEffect, useRef, useSyncExternalStore, type ComponentProps, type CSSProperties, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import fanPoster from '../../../content/demo/fan.jpg'
import fanMp4 from '../../../content/demo/fan.mp4'
import fanWebm from '../../../content/demo/fan.webm'
import stovePoster from '../../../content/demo/stove.jpg'
import stoveMp4 from '../../../content/demo/stove.mp4'
import stoveWebm from '../../../content/demo/stove.webm'
import { getLang, useT } from '../i18n'
import { I } from './icons'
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

/** The header: back button, title, and something on the right. `clear` leaves out the white. */
export function Hd({
  title,
  back,
  right,
  className = '',
  clear = false,
}: {
  title: ReactNode
  back?: string | (() => void)
  right?: ReactNode
  className?: string
  clear?: boolean
}) {
  const t = useT()
  const navigate = useNavigate()
  return (
    <div className={`hd ${clear ? '' : 'top'} ${className}`}>
      {back !== undefined && (
        <button type="button" className="rd" aria-label={t('ui.common.back')} onClick={() => (typeof back === 'string' ? navigate(back) : back())}>
          <I.back />
        </button>
      )}
      <h2 className="g">{title}</h2>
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
 * The scrolling part. `top` is the prototype's value (counted with its 46px status bar).
 * With top={0}, write the top padding as calc(var(--sb) + Npx), N = prototype value - 46.
 */
export function Scr({
  top = 108,
  pad = '0 20px 30px',
  className = '',
  style,
  children,
  ...props
}: ComponentProps<'div'> & { top?: number; pad?: string }) {
  return (
    <div {...props} className={`scr ${className}`} style={{ top: top >= 46 ? `calc(var(--sb) + ${top - 46}px)` : top, padding: pad, ...style }}>
      <div className="z">{children}</div>
    </div>
  )
}

/** The fixed bottom area: white, or `plain` with nothing behind it. */
export function Foot({ plain = false, className = '', style, children }: { plain?: boolean; className?: string; style?: CSSProperties; children: ReactNode }) {
  const box: CSSProperties = plain
    ? { left: 20, right: 20, bottom: 'max(30px, env(safe-area-inset-bottom))' }
    : { left: 0, right: 0, bottom: 0, padding: '12px 20px max(26px, env(safe-area-inset-bottom))', background: 'linear-gradient(#0d181300, #0d1813 18%)' }
  return (
    <div className={`abs ft ${className}`} style={{ ...box, ...style }}>
      {children}
    </div>
  )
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

/** Their photo, or two letters, in a circle. Decoration only: write the name beside it. */
export function Av({ name, id, size = 48 }: { name: string; id?: string; size?: number }) {
  const t = useT()
  const photo = usePhoto(id)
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

const CLIPS = {
  fan: { poster: fanPoster, mp4: fanMp4, webm: fanWebm },
  stove: { poster: stovePoster, mp4: stoveMp4, webm: stoveWebm },
}

/** A sample video (a computer render). */
export function Clip({ name }: { name: keyof typeof CLIPS }) {
  const video = useRef<HTMLVideoElement>(null)
  useEffect(() => {
    video.current!.muted = true
    video.current!.play().catch(() => {})
  }, [name])
  const clip = CLIPS[name]
  return (
    <video key={name} ref={video} muted loop autoPlay playsInline poster={clip.poster} aria-hidden="true">
      <source type="video/mp4" src={clip.mp4} />
      <source type="video/webm" src={clip.webm} />
    </video>
  )
}
