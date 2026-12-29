/** You (/profile, and /settings for older links): who you are, your courtyards, then your
 *  choices, and the `settings` slot with the language, notifications and the account. */
import { useRef, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { api, type ApiError } from '../api'
import { useMe } from '../auth'
import { Slot } from '../features'
import { CallTimes } from '../features/elder/CallTimes'
import { usePlants } from '../features/plant/store'
import { Chai } from '../features/notify/Chai'
import { useT } from '../i18n'
import { Button, Sheet, toast } from '../ui'
import { I } from '../ui/icons'
import { useReloadPeople } from '../ui/people'
import { Mini } from '../ui/plant/stage'
import { Av, Li, Op, Scr, Top, setTextSize, useTextSize } from '../ui/screen'

/** Your photo: chosen here, seen by the people in your courtyards. */
export function PhotoButton({ size = 84 }: { size?: number }) {
  const t = useT()
  const me = useMe()
  const input = useRef<HTMLInputElement>(null)
  const reload = useReloadPeople()
  const [busy, setBusy] = useState(false)
  const put = async (file?: File) => {
    if (!file) return
    setBusy(true)
    const form = new FormData()
    form.append('image', file)
    await api('PUT', '/me/photo', form).catch(() => toast(t('you.photo_bad')))
    await reload()
    setBusy(false)
  }
  return (
    <button type="button" className="you-photo" aria-label={t('you.photo_change')} aria-busy={busy} data-testid="you.photo" onClick={() => input.current!.click()}>
      <Av id={me.id} name={me.name || me.handle} size={size} />
      <span><I.cam /></span>
      <input ref={input} type="file" accept="image/*" hidden onClick={(event) => event.stopPropagation()} onChange={(event) => { void put(event.target.files?.[0]); event.target.value = '' }} />
    </button>
  )
}

function Edit({ onClose }: { onClose: () => void }) {
  const t = useT()
  const me = useMe()
  const reload = useReloadPeople()
  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const name = String(new FormData(event.currentTarget).get('name')).trim()
    api('PATCH', '/me', { name }).then(onClose, (problem: ApiError) => toast(t(problem.messageKey)))
  }
  const drop = () => api('DELETE', '/me/photo').then(reload, () => {})
  return (
    <Sheet title={t('you.edit')} onClose={onClose}>
      <form className="st" onSubmit={save}>
        <div className="rw"><PhotoButton /><button type="button" className="quest-link" onClick={() => void drop()}>{t('you.photo_drop')}</button></div>
        <label>{t('ui.name.label')}<input type="text" name="name" required maxLength={40} defaultValue={me.name} autoComplete="off" /></label>
        <Button type="submit">{t('courtyard.save')}</Button>
      </form>
    </Sheet>
  )
}

export function Settings() {
  const t = useT()
  const size = useTextSize()
  const me = useMe()
  const navigate = useNavigate()

  /** The next person to use this phone may read another language. `from` asks for the list itself. */
  const signOut = async () => {
    await api('POST', '/auth/signout')
    navigate('/language', { replace: true, state: { from: '/' } })
  }
  const plants = usePlants()
  const [editing, setEditing] = useState(false)

  return (
    <>
      <Scr top={0} pad="var(--sb) 20px 130px">
        <Top title={t('ui.dock.you')} />
        <div className="cd rw">
          <PhotoButton />
          <span className="g">
            <h2 style={{ overflowWrap: 'anywhere' }}>{me.name || me.handle}</h2>
            <span className="mu sm">{t(me.is_demo ? 'ui.profile.demo' : 'ui.profile.who_sees')}</span>
          </span>
          <button type="button" className="rd" aria-label={t('you.edit')} data-testid="you.edit" onClick={() => setEditing(true)}><I.pen /></button>
        </div>
        <div className="sec"><h2>{t('courtyard.mine')}</h2></div>
        <div className="strip">
          {plants?.map((group) => (
            <button key={group.group_id} type="button" className="you-yard" onClick={() => navigate(`/g/${group.group_id}`)}>
              <Mini plant={group} w="100%" h={104} />
              <b>{group.name}</b>
            </button>
          ))}
          <button type="button" className="you-yard add" onClick={() => navigate('/new')}><I.plus /><b>{t('courtyard.create')}</b></button>
        </div>
        <div style={{ marginTop: 14 }}>
          <Li icon={<I.heart />} title={t('connect.enjoy')} to="/interests" testid="you.interests" />
          <Li icon={<I.save />} title={t('connect.saved_title')} to="/topics" />
          <Li icon={<I.info />} title={t('you.how')} to="/help" testid="you.help" />
        </div>
        <div className="sec"><h2>{t('ui.settings.text_size')}</h2></div>
        <div className="three">
          {([1, 2, 3] as const).map((one) => (
            <Op key={one} on={size === one} testid={`you.size-${one}`} onClick={() => setTextSize(one)}>
              {t(one === 1 ? 'ui.settings.normal' : one === 2 ? 'ui.settings.larger' : 'you.largest')}
            </Op>
          ))}
        </div>
        <Slot name="settings" />
        <Chai />
        <CallTimes />
        <Button variant="ghost" style={{ marginTop: 24 }} onClick={() => void signOut()}>
          {t('core.signout')}
        </Button>
      </Scr>
      {editing && <Edit onClose={() => setEditing(false)} />}
    </>
  )
}
