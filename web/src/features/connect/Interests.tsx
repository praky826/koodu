/** What a person enjoys. Asked once after sign-up (`first`), and changed under You. */
import { useEffect, useState, type FormEvent } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { api, type ApiError } from '../../api'
import { useT } from '../../i18n'
import { useLoad } from '../../live'
import { Button, toast } from '../../ui'
import { I } from '../../ui/icons'
import { Foot, Hd, Scr } from '../../ui/screen'

export type Profile = { interests: Record<string, number>; own: string[]; share: boolean; suggest: boolean; choices: string[] }
const OWN_MOST = 5

export function Interests({ first, onBack, onDone }: { first?: boolean; onBack?: () => void; onDone?: () => void }) {
  const t = useT()
  const navigate = useNavigate()
  const from = (useLocation().state as { from?: string } | null)?.from ?? '/profile'
  const { data } = useLoad<Profile>('/connect/profile')
  const [form, setForm] = useState<Profile>()
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (data && !form) setForm(data)
  }, [data, form])
  const leave = onDone ?? (() => navigate(from))
  const save = async () => {
    setBusy(true)
    try {
      const { interests, own, share, suggest } = form!
      await api('PUT', '/connect/profile', { interests, own, share, suggest })
      if (!first) toast(t('connect.saved_profile'))
      leave()
    } catch (problem) {
      toast(t((problem as ApiError).messageKey))
      setBusy(false)
    }
  }
  /** Not chosen, enjoyed, loved, and round again. */
  const tap = (key: string) => {
    const interests = { ...form!.interests }
    const level = interests[key] ?? 0
    if (level === 2) delete interests[key]
    else interests[key] = level + 1
    setForm({ ...form!, interests })
  }
  const add = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const box = event.currentTarget.elements.namedItem('own') as HTMLInputElement
    const said = box.value.trim()
    if (said && !form!.own.includes(said) && form!.own.length < OWN_MOST) setForm({ ...form!, own: [...form!.own, said] })
    box.value = ''
  }
  const some = !!form && (Object.keys(form.interests).length > 0 || form.own.length > 0)
  return (
    <>
      <Hd title={<span data-testid="connect.interests">{t('connect.enjoy')}</span>} back={onBack ?? from} />
      <Scr pad={`6px 20px ${first ? 220 : 140}px`}>
        <p style={{ margin: '4px 0 18px' }}>{t('connect.enjoy_hint')}</p>
        {!form ? (
          <div className="skel" style={{ minHeight: 260 }} aria-busy="true" />
        ) : (
          <>
            <div className="chips">
              {form.choices.map((key) => {
                const level = form.interests[key] ?? 0
                return (
                  <button key={key} type="button" className={`chip ${level ? 'on' : ''}`} aria-pressed={level > 0} data-testid={`connect.like-${key}`} onClick={() => tap(key)}>
                    {level === 2 && <I.heart style={{ fill: 'currentColor' }} />}
                    {t(`connect.${key}`)}
                    {level === 2 && <span className="sr">{t('connect.loved')}</span>}
                  </button>
                )
              })}
              {form.own.map((own) => (
                <button key={own} type="button" className="chip on" aria-label={t('connect.remove', { name: own })} onClick={() => setForm({ ...form, own: form.own.filter((one) => one !== own) })}>
                  {own}<I.x />
                </button>
              ))}
            </div>
            <p className="sm" style={{ marginTop: 10 }}>{t('connect.twice')}</p>
            {form.own.length < OWN_MOST && (
              <form className="rw" style={{ marginTop: 16, gap: 10 }} onSubmit={add}>
                <input type="text" name="own" maxLength={30} autoComplete="off" className="g" aria-label={t('connect.own')} placeholder={t('connect.own')} />
                <button type="submit" className="chip" style={{ minHeight: 60 }}><I.plus />{t('connect.add')}</button>
              </form>
            )}
            <div className="cd" style={{ marginTop: 22 }}>
              <label className="tick">
                <input type="checkbox" checked={form.share} data-testid="connect.share" onChange={(event) => setForm({ ...form, share: event.target.checked })} />
                <span>{t('connect.share')}</span>
              </label>
              <p className="sm">{t('connect.share_text')}</p>
            </div>
            {!first && (
              <div className="cd" style={{ marginTop: 12 }}>
                <label className="tick">
                  <input type="checkbox" checked={form.suggest} onChange={(event) => setForm({ ...form, suggest: event.target.checked })} />
                  <span>{t('connect.suggest')}</span>
                </label>
                <p className="sm">{t('connect.suggest_text')}</p>
              </div>
            )}
          </>
        )}
      </Scr>
      <Foot>
        <Button disabled={busy || !form || (first && !some)} data-testid="connect.save" onClick={() => void save()}>{t(first ? 'ui.common.continue' : 'courtyard.save')}</Button>
        {first && <Button variant="quiet" data-testid="connect.skip" onClick={leave}>{t('courtyard.skip')}</Button>}
      </Foot>
    </>
  )
}
