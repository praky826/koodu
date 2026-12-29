/** What is only on this phone so far: a recording, which leaving would lose, and typed words,
 *  which are kept until they are sent. */
import { useEffect, useRef, useState } from 'react'
import { useMe } from '../../auth'
import { useT } from '../../i18n'
import { Button, Sheet } from '../../ui'

// The router listens from its first drawing on, and whoever listens first is asked first.
let guard: ((event: PopStateEvent) => void) | undefined
window.addEventListener('popstate', (event) => guard?.(event), true)

/** Asks once before a recording is lost, whether by the arrow, an X or the phone's own Back.
 *  `out`: how to leave. `step`: Back only goes one step back inside the page. */
export function useLeaving(risk: boolean, out: () => void, step?: () => void) {
  const t = useT()
  const [asking, setAsking] = useState(false)
  const now = useRef({ risk, step })
  now.current = { risk, step }
  const free = useRef(false)
  useEffect(() => {
    const at: number = window.history.state?.idx ?? 0
    let returning = false
    // The page has already gone back one, so it is put right again.
    const back = (event: PopStateEvent) => {
      if (returning) {
        returning = false
        return event.stopImmediatePropagation()
      }
      const { risk, step } = now.current
      if (free.current || !(risk || step)) return
      event.stopImmediatePropagation()
      returning = true
      window.history.go(at - (event.state?.idx ?? at - 1))
      if (step) step()
      else setAsking(true)
    }
    const close = (event: BeforeUnloadEvent) => {
      if (now.current.risk && !free.current) event.preventDefault()
    }
    const outer = guard // a sheet on a page: the sheet is asked
    guard = back
    window.addEventListener('beforeunload', close)
    return () => {
      if (guard === back) guard = outer
      window.removeEventListener('beforeunload', close)
    }
  }, [])
  const go = () => {
    free.current = true
    setAsking(false)
    out()
  }
  const keep = () => {
    setAsking(false)
    // Escape has already closed the sheet that the recorder is in.
    document.querySelectorAll<HTMLDialogElement>('dialog.layer:not([open], [data-testid="memories.leave"])').forEach((sheet) => sheet.showModal())
  }
  return {
    leave: () => (step ? step() : risk ? setAsking(true) : go()),
    /** Without asking: it is saved. */
    go,
    asking: asking && (
      <Sheet title={t('memories.leave_title')} onClose={keep} testid="memories.leave"
        foot={<Button data-testid="memories.leave-keep" onClick={keep}>{t('memories.leave_keep')}</Button>}
        more={<Button variant="danger" data-testid="memories.leave-yes" onClick={go}>{t('memories.delete_yes')}</Button>} />
    ),
  }
}

/** Typed words, put back when the person returns to the same place. Gone with the browser tab. */
export function useDraft<T>(place: string) {
  const key = `koodu_draft_${useMe().id}_${place}`
  const [found] = useState(() => {
    try {
      return JSON.parse(sessionStorage.getItem(key) ?? 'null') as T | null
    } catch {
      return null
    }
  })
  const keep = (draft: T | null) => (draft ? sessionStorage.setItem(key, JSON.stringify(draft)) : sessionStorage.removeItem(key))
  return [found, keep] as const
}
