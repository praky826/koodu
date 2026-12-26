import { useEffect, useRef, type RefObject } from 'react'

/** A full-screen dialog: the page behind it cannot be reached while it is open. */
export function useModal() {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current
    if (dialog && !dialog.open) dialog.showModal()
    return () => dialog?.close()
  }, [])
  return ref
}

/** A browser may close a dialog on a second Escape whatever we say, so open it again. */
export const reopen = (ref: RefObject<HTMLDialogElement | null>) => () => {
  if (ref.current && !ref.current.open) ref.current.showModal()
}
