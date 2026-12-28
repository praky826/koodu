/** May Koodu read my echoes? Until there is a yes, nothing is made from them. Only this person
 *  sees their answer, here or on the privacy page, where it can be changed at any time. */
import { useState } from 'react'
import { api } from '../../api'
import { useT } from '../../i18n'
import { useLoad } from '../../live'
import { Button, toast } from '../../ui'

type Reading = { yes: boolean | null }

/** `always`: also when they have answered, to change it. */
export function Agree({ always = false }: { always?: boolean }) {
  const t = useT()
  const { data, reload } = useLoad<Reading>('/reading')
  const [busy, setBusy] = useState(false)
  if (!data || (data.yes !== null && !always)) return null
  const say = async (yes: boolean) => {
    setBusy(true)
    try {
      await api('PUT', '/reading', { yes })
      toast(t(yes ? 'ask.agree_yes_done' : 'ask.agree_no_done'))
      await reload()
    } catch {
      toast(t('memories.try_again'))
    } finally {
      setBusy(false)
    }
  }
  return (
    <section className="cd ask-agree" data-testid="agree">
      <h3>{t('ask.agree_title')}</h3>
      <p>{t('ask.agree_what')}</p>
      <p>{t('ask.agree_who')}</p>
      <p className="mu sm">{t('ask.agree_change')}</p>
      {data.yes !== null && <p role="status"><b>{t(data.yes ? 'ask.agree_now_yes' : 'ask.agree_now_no')}</b></p>}
      {data.yes !== true && <Button disabled={busy} data-testid="agree.yes" onClick={() => void say(true)}>{t('ask.agree_yes')}</Button>}
      {data.yes !== false && <Button variant="ghost" disabled={busy} data-testid="agree.no" onClick={() => void say(false)}>{t('ask.agree_no')}</Button>}
    </section>
  )
}
