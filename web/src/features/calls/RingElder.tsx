/**
 * Ringing a grandparent on their own phone, from yours. Koodu only dials: the call is an
 * ordinary one. Afterwards "We talked" meets their request and grows the plant, and neither
 * the server nor the family learns who rang.
 */
import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { api, ApiError } from '../../api'
import { useMe } from '../../auth'
import { useT } from '../../i18n'
import { Button, Sheet, toast } from '../../ui'
import { I } from '../../ui/icons'
import { Av } from '../../ui/screen'
import { Words } from '../../ui/Words'
import { useLoad } from '../../live'
import type { Moment } from '../moments/types'
import type { ElderCard } from '../elder/types'
import { heard } from './after'
import { keepTel, talked, telOf } from './kept'

export function RingElder({ group, elder, onClose }: { group: string; elder: ElderCard; onClose: () => void }) {
  const t = useT()
  const navigate = useNavigate()
  const demo = useMe().is_demo
  const [tel, setTel] = useState(() => telOf(group))
  const [typing, setTyping] = useState(false)
  const [busy, setBusy] = useState(false)
  const { name } = elder
  const { data: photos } = useLoad<Moment[]>(`/groups/${group}/moments`)
  const tell = photos?.filter((one) => one.caption).slice(0, 2) ?? []

  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    keepTel(group, String(new FormData(event.currentTarget).get('tel')))
    setTel(telOf(group))
    setTyping(false)
  }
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
        {elder.call_time && (
          <div className="ring-said">
            <span className="mu sm">{t('calls.they_said')}</span>
            <Words kind="call_time" id={group} text={elder.call_time.text} lang={elder.call_time.lang} />
          </div>
        )}
      </div>
      {tell.length > 0 && (
        <section>
          <h3 style={{ marginBottom: 8 }}>{t('calls.tell')}</h3>
          {tell.map((one) => (
            <div key={one.id} className="rw ring-tell">
              <img src={one.image_url} alt="" />
              <span className="g"><b>{one.mine ? t('ui.common.you') : one.from.name}</b><span className="mu sm" lang={one.lang} dir="auto">{one.caption}</span></span>
            </div>
          ))}
        </section>
      )}
      {demo ? (
        <p className="ct"><span className="sample">{t('calls.sample_phone')}</span></p>
      ) : tel && !typing ? (
        <>
          <a className="bt b1" href={`tel:${tel}`} data-testid="calls.dial"><I.call />{t('calls.dial')}</a>
          <p className="sm ct">{t('calls.ordinary')} <button type="button" className="quest-link" onClick={() => setTyping(true)}>{t('calls.change')}</button></p>
        </>
      ) : (
        <form className="st" onSubmit={save}>
          <label>
            {t('elder.phone')}
            <input name="tel" type="tel" required minLength={8} maxLength={20} autoComplete="off" defaultValue={tel} data-testid="calls.tel" />
          </label>
          <p className="sm">{t('calls.only_here')}</p>
          <Button type="submit" data-testid="calls.keep">{t('calls.keep')}</Button>
        </form>
      )}
      <Button variant={demo ? 'primary' : 'ghost'} disabled={busy} data-testid="calls.talked" onClick={() => void done()}>
        <I.heart />{t('calls.talked')}
      </Button>
      <p className="sm ct">{t('calls.talked_text')}</p>
    </Sheet>
  )
}
