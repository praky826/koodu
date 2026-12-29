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
import { toast } from '../../ui'
import { Av } from '../../ui/screen'
import { Words } from '../../ui/Words'
import type { ElderCard } from '../elder/types'
import { heard } from './after'
import { talked } from './kept'
import { RingSheet } from './RingSheet'
import { Tell } from './Tell'

export function RingElder({ group, elder, onClose }: { group: string; elder: ElderCard; onClose: () => void }) {
  const t = useT()
  const navigate = useNavigate()
  const demo = useMe().is_demo
  const [busy, setBusy] = useState(false)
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
    <RingSheet name={name} face={(size) => <Av name={name} src={elder.photo} size={size} />} of={group} sample={demo}
      busy={busy} onTalked={() => void done()} onClose={onClose}>
      {(elder.asked_for_you || elder.call_time) && (
        <section className="ring-said">
          {elder.asked_for_you && <p data-testid="elder.asked-you"><b>{t('elder.asked_you')}</b></p>}
          {elder.call_time && (
            <>
              <span className="mu sm">{t('calls.they_said')}</span>
              <Words kind="call_time" id={group} text={elder.call_time.text} lang={elder.call_time.lang} className="lead said" />
            </>
          )}
        </section>
      )}
      <Tell group={group} elder={name} />
    </RingSheet>
  )
}
