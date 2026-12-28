/** Shared components: Button, Sheet and toast. The screen pieces are in ./screen. */
import {
  useEffect,
  useRef,
  useSyncExternalStore,
  type ButtonHTMLAttributes,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import { useT } from '../i18n'
import { I } from './icons'

/** `cta` looks like `primary`. Use one filled button per screen. */
type Variant = 'primary' | 'cta' | 'ghost' | 'quiet' | 'danger'
const CLASS: Record<Variant, string> = { primary: 'b1', cta: 'b1', ghost: 'b2', quiet: 'b3', danger: 'b2 danger' }

export function Button({
  variant = 'primary',
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return <button type="button" className={`bt ${CLASS[variant]} ${className}`} {...props} />
}

/** A white sheet at the foot of a layer. Escape, the close button or a tap outside closes it.
 *  `x`: the way out is one X beside the title, in place of the button at the foot. */
export function Sheet({ title, onClose, x = false, children }: { title: string; onClose: () => void; x?: boolean; children: ReactNode }) {
  const t = useT()
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current
    if (dialog && !dialog.open) dialog.showModal()
  }, [])
  // Drawn over the whole app, not where it was opened: a row of faces would style its buttons.
  return createPortal(
    <dialog
      ref={ref}
      className="layer under"
      aria-label={title}
      onClose={onClose}
      onClick={(event) => event.target === ref.current && onClose()}
    >
      <div className="panel">
        {x ? (
          <div className="rw panel-top">
            <h2 className="g">{title}</h2>
            <button type="button" className="rd" aria-label={t('core.close')} data-testid="sheet.x" onClick={onClose}><I.x /></button>
          </div>
        ) : <h2>{title}</h2>}
        {children}
        {!x && <Button variant="ghost" onClick={onClose}>{t('core.close')}</Button>}
      </div>
    </dialog>,
    document.querySelector('.ph') ?? document.body,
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
