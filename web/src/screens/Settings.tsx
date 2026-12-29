/** You (/profile, and /settings for older links): who you are, your courtyards, your people and
 *  interests, the size of the words, and the `settings` slot: language, notices, the account. */
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { api, type ApiError } from '../api'
import { useMe } from '../auth'
import { Slot } from '../features'
import { usePlants } from '../features/plant/store'
import { useT } from '../i18n'
import { Button, Sheet, toast } from '../ui'
import { I } from '../ui/icons'
import { usePhoto, useReloadPeople } from '../ui/people'
import { Mini } from '../ui/plant/stage'
import { Av, Li, Scr, SizeOfText, Strip, Top } from '../ui/screen'

/** Your photo, with a camera on it. It is sent at once, or, with `onPick`, kept for the form it is in. */
export function PhotoButton({ size = 84, src, onPick }: { size?: number; src?: string | null; onPick?: (file: File) => void }) {
  const t = useT()
  const me = useMe()
  const input = useRef<HTMLInputElement>(null)
  const reload = useReloadPeople()
  const [busy, setBusy] = useState(false)
  const put = async (file?: File) => {
    if (!file) return
    if (onPick) return onPick(file)
    setBusy(true)
    await sendPhoto(file).catch(() => toast(t('you.photo_bad')))
    await reload()
    setBusy(false)
  }
  return (
    <button type="button" className="you-photo" aria-label={t('you.photo_change')} aria-busy={busy} data-testid="you.photo" onClick={() => input.current!.click()}>
      {src === undefined ? <Av id={me.id} name={me.name || me.handle} size={size} /> : <Av name={me.name || me.handle} src={src ?? undefined} size={size} />}
      <span><I.cam /></span>
      <input ref={input} type="file" accept="image/*" hidden onClick={(event) => event.stopPropagation()} onChange={(event) => { void put(event.target.files?.[0]); event.target.value = '' }} />
    </button>
  )
}
const sendPhoto = (file: File) => {
  const form = new FormData()
  form.append('image', file)
  return api('PUT', '/me/photo', form)
}

/** Nothing changes before Save: a new photo is only shown here until then. */
function Edit({ onClose }: { onClose: () => void }) {
  const t = useT()
  const me = useMe()
  const reload = useReloadPeople()
  const has = !!usePhoto(me.id)
  /** undefined: as it is; null: taken away. */
  const [photo, setPhoto] = useState<{ file: File; url: string } | null>()
  const [busy, setBusy] = useState(false)
  useEffect(() => () => { if (photo) URL.revokeObjectURL(photo.url) }, [photo])
  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const name = String(new FormData(event.currentTarget).get('name')).trim()
    setBusy(true)
    try {
      if (photo !== undefined) await (photo ? sendPhoto(photo.file) : api('DELETE', '/me/photo')).catch(() => { throw 'you.photo_bad' })
      await api('PATCH', '/me', { name })
      await reload()
      onClose()
    } catch (problem) {
      toast(t(typeof problem === 'string' ? problem : (problem as ApiError).messageKey))
      setBusy(false)
    }
  }
  return (
    <Sheet title={t('you.edit')} onClose={onClose}
      foot={<Button type="submit" form="you-edit" disabled={busy}>{t('courtyard.save')}</Button>}>
      <form id="you-edit" className="stack" onSubmit={(event) => void save(event)}>
        <div className="you-photo-edit">
          <PhotoButton size={120} src={photo === undefined ? undefined : (photo?.url ?? null)} onPick={(file) => setPhoto({ file, url: URL.createObjectURL(file) })} />
          {(photo || (has && photo !== null)) && <Button variant="quiet" onClick={() => setPhoto(has ? null : undefined)}>{t('you.photo_drop')}</Button>}
          <p className="sm">{t('you.photo_optional')}</p>
        </div>
        <label>{t('ui.name.label')}<input type="text" name="name" required maxLength={40} defaultValue={me.name} autoComplete="off" /></label>
      </form>
    </Sheet>
  )
}

export function Settings() {
  const t = useT()
  const me = useMe()
  const navigate = useNavigate()
  const plants = usePlants()
  const [editing, setEditing] = useState(false)

  return (
    <>
      <Scr top={0} pad="var(--sb) 20px 130px">
        <Top title={t('ui.dock.you')} />
        <button type="button" className="cd rw" data-testid="you.edit" aria-label={`${me.name || me.handle}. ${t('you.edit')}`} onClick={() => setEditing(true)}>
          <Av id={me.id} name={me.name || me.handle} size={72} />
          <span className="g">
            <b className="you-name">{me.name || me.handle}</b>
            <span className="mu sm">{t(me.is_demo ? 'ui.profile.demo' : 'ui.profile.who_sees')}</span>
          </span>
          <span className="tl round"><I.pen /></span>
        </button>
        <div className="sec"><h2>{t('courtyard.mine')}</h2></div>
        <Strip className="you-yards">
          {plants?.map((group) => (
            <button key={group.group_id} type="button" className="you-yard" onClick={() => navigate(`/g/${group.group_id}`)}>
              <Mini plant={group} w="100%" h={104} />
              <b>{group.name}</b>
            </button>
          ))}
          <button type="button" className="you-yard add" onClick={() => navigate('/new')}><span className="tl round"><I.plus /></span><b>{t('courtyard.create')}</b></button>
        </Strip>
        <div className="list" style={{ marginTop: 32 }}>
          <Li icon={<I.users />} title={t('ui.settings.close_people')} to="/close" testid="you.close" />
          <Li icon={<I.heart />} title={t('connect.enjoy')} to="/interests" testid="you.interests" />
          <Li icon={<I.save />} title={t('connect.saved_title')} to="/topics" />
        </div>
        <div className="sec"><h2>{t('ui.settings.text_size')}</h2></div>
        <SizeOfText />
        <Slot name="settings" />
      </Scr>
      {editing && <Edit onClose={() => setEditing(false)} />}
    </>
  )
}
