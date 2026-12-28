/**
 * Ringing a grandparent on their own phone, from yours. Koodu only dials: the call is an
 * ordinary one. Afterwards "We talked" meets their request and grows the plant, and neither
 * the server nor the family learns who rang.
 */
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api, ApiError } from '../../api'
import { useMe } from '../../auth'
import { useT } from '../../i18n'
import { Sheet, toast } from '../../ui'
import { Av } from '../../ui/screen'
import { Words } from '../../ui/Words'
import type { ElderCard } from '../elder/types'
import { heard } from './after'
import { Dial, SampleDial } from './Dial'
import { talked } from './kept'
import { Talked } from './Talked'
import { Tell } from './Tell'

export function RingElder({ group, elder, onClose }: { group: string; elder: ElderCard; onClose: () => void }) {
  const t = useT()
  const navigate = useNavigate()
  const demo = useMe().is_demo
  const [busy, setBusy] = useState(false)
  const [rang, setRang] = useState(false)
  const { name } = elder

  const done = async () => {
    setBusy(true)
    try {
      await api('POST', `/groups/${group}/elder/called`)
    } catch (problem) {
      setBusy(false)
      return toast(t((problem as ApiError).messageKey))
    }
    talked(`elder ${group}`)
    await heard(group)
    onClose()
    navigate(`/g/${group}`, { state: { contact: 'call' } })
  }

  return (
    <Sheet x title={t('calls.call_one', { name })} onClose={onClose}>
      <div className="ring-who">
        <Av name={name} src={elder.photo} size={84} />
        {elder.asked_for_you && <p data-testid="elder.asked-you">{t('elder.asked_you')}</p>}
        {elder.call_time && (
          <div className="ring-said">
            <span className="mu sm">{t('calls.they_said')}</span>
            <Words kind="call_time" id={group} text={elder.call_time.text} lang={elder.call_time.lang} />
          </div>
        )}
      </div>
      <Tell group={group} elder={name} />
      {!rang && (demo ? <SampleDial onRang={() => setRang(true)} /> : <Dial of={group} onRang={() => setRang(true)} />)}
      <Talked rang={rang} name={name} busy={busy} onYes={() => void done()} onNo={() => { onClose(); toast(t('calls.no_answer_text')) }} />
    </Sheet>
  )
}
