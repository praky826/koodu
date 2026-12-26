/** On every signed-out screen: a private sandbox, then the language list (R30). */
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api, ApiError, type Me } from '../../api'
import { chosenLang, useT } from '../../i18n'
import { Button, toast } from '../../ui'

export function TryDemo() {
  const t = useT()
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)

  const start = async () => {
    setBusy(true)
    // A visitor who came by an invite link goes to the sample groups, not to that link.
    sessionStorage.removeItem('koodu_next')
    sessionStorage.removeItem('koodu_join')
    const chosen = chosenLang()
    navigate('/language')
    try {
      const me = await api<Me>('POST', '/demo/start')
      // A language picked before this stays picked.
      if (chosen && chosen !== me.lang) await api('PATCH', '/me', { lang: chosen, voice_lang: chosen })
    } catch (problem) {
      toast(t((problem as ApiError).messageKey))
      setBusy(false)
    }
  }

  return (
    <>
      <Button variant="cta" className="demo-try" data-testid="demo.start" disabled={busy} onClick={() => void start()}>
        {t('demo.try')}
      </Button>
      {/* Nothing can be tapped until the sandbox is there: its account would undo it. */}
      {busy && <div className="demo-wait" aria-busy="true" />}
    </>
  )
}
