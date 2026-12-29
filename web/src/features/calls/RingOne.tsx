/**
 * Before one person is rung: the same sheet as for a grandparent, and only its button rings.
 * `inApp`: a call in Koodu; without it (this server has no line for sound) their own phone is
 * rung from yours. "We talked" grows the plants the two share, and nobody learns who.
 */
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api, ApiError } from '../../api'
import { useMe } from '../../auth'
import { useT } from '../../i18n'
import { toast } from '../../ui'
import { Av } from '../../ui/screen'
import { heard } from './after'
import { talked } from './kept'
import { lately } from './lately'
import type { Ringing } from './ringPerson'
import { RingSheet } from './RingSheet'
import { Tell } from './Tell'

export function RingOne({ person: { id, name, group, title }, inApp, onClose }: { person: Ringing; inApp?: (title?: string) => void; onClose: () => void }) {
  const t = useT()
  const navigate = useNavigate()
  const demo = useMe().is_demo
  const [busy, setBusy] = useState(false)
  // Their newest story, if this person may read one, is the best thing to ask about; else it is
  // the question of the day. The ringing screen shows the same. undefined: not known yet.
  const [about, setAbout] = useState<string | null | undefined>(title)
  useEffect(() => {
    let gone = false
    if (!title) void lately(id).then((found) => gone || setAbout(found ?? null))
    return () => {
      gone = true
    }
  }, [id, title])
  const done = async () => {
    setBusy(true)
    try {
      await api('POST', `/people/${id}/called`)
    } catch (problem) {
      setBusy(false)
      return toast(t((problem as ApiError).messageKey))
    }
    talked(id)
    if (group) await heard(group)
    onClose()
    if (!group) return toast(t('ui.call.good'))
    navigate(`/g/${group}`, { state: { contact: 'call' } })
  }
  return (
    <RingSheet name={name} face={(size) => <Av id={id} name={name} size={size} />} of={id} sample={demo} inApp={inApp && (() => inApp(about ?? undefined))}
      busy={busy} onTalked={() => void done()} onClose={onClose}>
      <Tell group={group} not={id} title={about} />
    </RingSheet>
  )
}
