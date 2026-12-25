/** Shared components: Button, Header, Sheet and toast. */
import {
  useEffect,
  useRef,
  useSyncExternalStore,
  type ButtonHTMLAttributes,
  type ReactNode,
} from 'react'
import { useNavigate } from 'react-router-dom'
import { useT } from '../i18n'

type Variant = 'primary' | 'cta' | 'ghost'

export function Button({
  variant = 'primary',
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return <button type="button" className={`btn btn-${variant} ${className}`} {...props} />
}

export function Header({ title, back, children }: { title: string; back?: string; children?: ReactNode }) {
  const t = useT()
  const navigate = useNavigate()
  return (
    <header className="header">
      {back !== undefined && (
        <button type="button" className="round" aria-label={t('core.back')} onClick={() => navigate(back)}>
          <span aria-hidden="true" className="flip">‹</span>
        </button>
      )}
      <h1>{title}</h1>
      {children}
    </header>
  )
}

/** A bottom sheet. Escape, the close button or a tap outside closes it. */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const t = useT()
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current
    if (dialog && !dialog.open) dialog.showModal()
  }, [])
  return (
    <dialog
      ref={ref}
      className="sheet"
      aria-label={title}
      onClose={onClose}
      onClick={(event) => event.target === ref.current && onClose()}
    >
      <div className="sheet-body">
        <h2>{title}</h2>
        {children}
        <Button variant="ghost" onClick={onClose}>
          {t('core.close')}
        </Button>
      </div>
    </dialog>
  )
}

let message = ''
let timer: ReturnType<typeof setTimeout>
const listeners = new Set<() => void>()
const announce = (text: string) => {
  message = text
  listeners.forEach((listener) => listener())
}

/** A short notice. Never for instants: they are silent. */
export function toast(text: string) {
  clearTimeout(timer)
  announce(text)
  timer = setTimeout(() => announce(''), 2500)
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
    <div className={`toast ${text ? 'on' : ''}`} role="status">
      {text}
    </div>
  )
}
