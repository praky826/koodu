/** On every signed-out screen: a private sandbox, then the language list (R30). */
import { useSyncExternalStore } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { api, ApiError, type Me } from '../../api'
import { chosenLang, useT } from '../../i18n'
import { Button } from '../../ui'

// Kept outside the component: going to /language draws the welcome slot anew, and the
// sandbox may still be on its way. `failed`: why the last try did not work, and on which page.
let now: { starting: boolean; failed?: { key: string; at: string } } = { starting: false }
const listeners = new Set<() => void>()
const set = (value: typeof now) => {
  now = value
  listeners.forEach((listener) => listener())
}
const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

export function TryDemo() {
  const t = useT()
  const navigate = useNavigate()
  const { starting: busy, failed } = useSyncExternalStore(subscribe, () => now)
  const { pathname } = useLocation()

  const start = async () => {
    set({ starting: true })
    // A visitor who came by an invite link goes to the sample groups, not to that link.
    sessionStorage.removeItem('koodu_next')
    sessionStorage.removeItem('koodu_join')
    const chosen = chosenLang()
    navigate('/language')
    try {
      const me = await api<Me>('POST', '/demo/start')
      // A language picked before this stays picked.
      if (chosen && chosen !== me.lang) await api('PATCH', '/me', { lang: chosen, voice_lang: chosen })
      // The person is signed in by now; after signing out it can be tapped again.
      set({ starting: false })
    } catch (problem) {
      // Back to where they tapped, with the reason under the button.
      if (pathname !== '/language') navigate(-1)
      set({ starting: false, failed: { key: (problem as ApiError).messageKey, at: pathname } })
    }
  }

  return (
    <>
      <Button variant="ghost" className="demo-try" data-testid="demo.start" disabled={busy} onClick={() => void start()}>
        {t('demo.try')}
      </Button>
      {failed?.at === pathname && <p role="alert" className="error sm ct">{t(failed.key)}</p>}
      {/* Nothing can be tapped until the sandbox is there: its account would undo it. */}
      {busy && <div className="demo-wait" aria-busy="true" />}
    </>
  )
}
