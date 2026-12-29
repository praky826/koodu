/** Shared components: Button, Sheet and toast. The screen pieces are in ./screen. */
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ButtonHTMLAttributes,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import { useT } from '../i18n'
import { I } from './icons'
import { footFits, useSeen } from './screen'

/** `primary`: the next step. `call`: rings somebody, and nothing else. One of the two to a screen.
 *  `ghost`: a second choice. `quiet`: only words. `cta` is an older name of `primary`. */
type Variant = 'primary' | 'cta' | 'call' | 'ghost' | 'quiet' | 'danger'
const CLASS: Record<Variant, string> = { primary: 'b1', cta: 'b1', call: 'bc', ghost: 'b2', quiet: 'b3', danger: 'b2 danger' }

export function Button({
  variant = 'primary',
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return <button type="button" className={`bt ${CLASS[variant]} ${className}`} {...props} />
}

/**
 * A sheet at the foot of the window. Escape, the X or a tap outside closes it. The head and the
 * `foot` stay while the rest scrolls; a foot that would take more than a third of the window
 * stands right after the head instead, so that it is always on the first screen.
 * `face`: a picture beside the title. `more`: lesser buttons under the foot; without room they
 * come last.
 */
export function Sheet({ title, onClose, face, foot, more, testid, children }: {
  title: string
  onClose: () => void
  /** Every sheet has the X now; kept for older callers. */
  x?: boolean
  face?: ReactNode
  foot?: ReactNode
  more?: ReactNode
  testid?: string
  children?: ReactNode
}) {
  const t = useT()
  const name = useId()
  const ref = useRef<HTMLDialogElement>(null)
  const footBox = useRef<HTMLDivElement>(null)
  const moreBox = useRef<HTMLDivElement>(null)
  const [held, setHeld] = useState<'all' | 'main' | 'none'>('all')
  // Over the whole app, not where it was opened: a row of faces would style its buttons. On the
  // first drawing `.ph` is not there yet, so the dialog can move; it is opened again wherever it is.
  const home = document.querySelector('.ph') ?? document.body
  const back = useRef<Element | null>(null)
  useLayoutEffect(() => {
    const dialog = ref.current
    if (dialog && !dialog.open) {
      back.current ??= document.activeElement
      dialog.showModal()
    }
  }, [home])
  useEffect(() => () => (back.current as HTMLElement | null)?.focus?.({ preventScroll: true }), [])
  const measure = useCallback(() => {
    const a = footBox.current?.offsetHeight ?? 0
    const b = moreBox.current?.offsetHeight ?? 0
    setHeld(footFits(a + b + 32) ? 'all' : footFits(a + 32) ? 'main' : 'none')
  }, [])
  useLayoutEffect(() => {
    const watch = new ResizeObserver(measure)
    if (footBox.current) watch.observe(footBox.current)
    if (moreBox.current) watch.observe(moreBox.current)
    measure()
    return () => watch.disconnect()
  }, [measure, held, !!foot, !!more])
  useSeen(measure)
  const second = more ? <div ref={moreBox}>{more}</div> : null
  const feet = foot || (more && held === 'all') ? (
    <div key="foot" className="panel-foot">
      {foot && <div ref={footBox} className="st">{foot}</div>}
      {held === 'all' && second}
    </div>
  ) : null
  return createPortal(
    <dialog
      ref={ref}
      className="layer under"
      aria-labelledby={name}
      data-testid={testid}
      // React hands these up to a sheet that this one was opened from.
      onCancel={(event) => event.stopPropagation()}
      onClose={(event) => { event.stopPropagation(); onClose() }}
      onClick={(event) => event.target === ref.current && onClose()}
    >
      <div className={`panel ${held === 'none' ? 'loose' : ''}`}>
        <div className="panel-head">
          {face}
          <h2 id={name}>{title}</h2>
          <button type="button" className="rd" aria-label={t('core.close')} data-testid="sheet.x" onClick={onClose}><I.x /></button>
        </div>
        {held === 'none' && feet}
        <div key="mid" className="panel-mid">
          <div className="z">{children}</div>
          {held !== 'all' && second}
        </div>
        {held !== 'none' && feet}
      </div>
    </dialog>,
    home,
  )
}

let message = ''
let timer: ReturnType<typeof setTimeout>
const listeners = new Set<() => void>()
const announce = (text: string) => {
  message = text
  listeners.forEach((listener) => listener())
}

/** A short notice, low on the screen, so that it never covers the way back. Longer words
 *  stay a little longer. Never for instants: they are silent. */
export function toast(text: string) {
  clearTimeout(timer)
  announce(text)
  timer = setTimeout(() => announce(''), Math.min(5000, 1600 + text.length * 35))
}

export function Toasts() {
  const text = useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => message,
  )
  return (
    <div className={text ? 'say' : undefined} role="status">
      {text}
    </div>
  )
}
