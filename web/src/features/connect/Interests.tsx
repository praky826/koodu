/** What a person enjoys. Asked for in the chat, and changed under You. */
import { useEffect, useState, type FormEvent } from 'react'
import { useLocation } from 'react-router-dom'
import { api, type ApiError } from '../../api'
import { useT } from '../../i18n'
import { useLoad } from '../../live'
import { Button, toast } from '../../ui'
import { I } from '../../ui/icons'
import { Foot, Hd, Scr, useBack } from '../../ui/screen'

export type Profile = { interests: Record<string, number>; own: string[]; share: boolean; suggest: boolean; choices: string[] }
const OWN_MOST = 5

export function Interests() {
  const t = useT()
  const from = (useLocation().state as { from?: string } | null)?.from ?? '/profile'
  const { data } = useLoad<Profile>('/connect/profile')
  const [form, setForm] = useState<Profile>()
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (data && !form) setForm(data)
  }, [data, form])
  const leave = useBack()
  // Going back keeps what was changed, as Save does.
  const back = () => (form && form !== data && !busy ? void save() : leave(from))
  const save = async () => {
    setBusy(true)
    try {
      const { interests, own, share, suggest } = form!
      await api('PUT', '/connect/profile', { interests, own, share, suggest })
      toast(t('connect.saved_profile'))
      leave(from)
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
  return (
    <>
      <Hd title={<span data-testid="connect.interests">{t('connect.enjoy')}</span>} back={back} />
      <Scr pad="0 20px 24px">
        <p style={{ margin: '4px 0 18px' }}>{t('connect.enjoy_hint')}</p>
        {!form ? (
          <div className="skel" style={{ minHeight: 260 }} aria-busy="true" />
        ) : (
          <>
            <div className="chips">
              {form.choices.map((key) => {
                const level = form.interests[key] ?? 0
                return (
                  <button key={key} type="button" className={`chip ${level === 2 ? 'loved' : ''}`} aria-pressed={level > 0} data-testid={`connect.like-${key}`} onClick={() => tap(key)}>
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
            {form.own.length < OWN_MOST && (
              <form className="field-do" style={{ marginTop: 20 }} onSubmit={add}>
                <input type="text" name="own" maxLength={30} autoComplete="off" aria-label={t('connect.own')} placeholder={t('connect.own')} />
                <Button type="submit" variant="ghost"><I.plus />{t('connect.add')}</Button>
              </form>
            )}
            <div className="cd" style={{ marginTop: 22 }}>
              <label className="tick">
                <input type="checkbox" checked={form.share} data-testid="connect.share" onChange={(event) => setForm({ ...form, share: event.target.checked })} />
                <span>{t('connect.share')}</span>
              </label>
              <p className="sm">{t('connect.share_text')}</p>
            </div>
            <div className="cd" style={{ marginTop: 12 }}>
              <label className="tick">
                <input type="checkbox" checked={form.suggest} onChange={(event) => setForm({ ...form, suggest: event.target.checked })} />
                <span>{t('connect.suggest')}</span>
              </label>
              <p className="sm">{t('connect.suggest_text')}</p>
            </div>
          </>
        )}
      </Scr>
      <Foot>
        <Button disabled={busy || !form} data-testid="connect.save" onClick={() => void save()}>{t('courtyard.save')}</Button>
      </Foot>
    </>
  )
}
