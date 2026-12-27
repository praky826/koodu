/** Asked once, after the first photo (rule 10). The browser's own question comes only
 *  after a yes to this one. */
import { useEffect, useRef, useState } from 'react'
import { on } from '../../bus'
import { useT } from '../../i18n'
import { Button, toast } from '../../ui'
import { I } from '../../ui/icons'
import { needsHomeScreen, subscribe, supported } from './push'

const ASKED = 'koodu_push_asked'
const AFTER_UNDO_MS = 5500

const worthAsking = () =>
  !localStorage.getItem(ASKED) &&
  (needsHomeScreen() || (supported() && Notification.permission === 'default'))

export function Ask() {
  const t = useT()
  const [open, setOpen] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    const stop = on('photo_sent', () => {
      if (timer === undefined && worthAsking())
        timer = setTimeout(() => {
          timer = undefined
          if (worthAsking()) setOpen(true)
        }, AFTER_UNDO_MS)
    })
    return () => {
      stop()
      clearTimeout(timer)
    }
  }, [])

  useEffect(() => {
    if (open && !dialog.current?.open) dialog.current?.showModal()
  }, [open])

  if (!open) return null
  const done = () => {
    localStorage.setItem(ASKED, '1')
    setOpen(false)
  }
  const allow = async () => {
    done()
    try {
      if ((await Notification.requestPermission()) === 'granted') await subscribe()
    } catch {
      toast(t('notify.failed'))
    }
  }
  const ios = needsHomeScreen()
  return (
    <dialog ref={dialog} className="layer under" aria-label={t('notify.ask_title')} onClose={done}>
      <div className="panel ct" data-testid="notify.ask">
        <span style={{ display: 'inline-grid', placeItems: 'center', width: 64, height: 64, borderRadius: '50%', background: 'var(--soft)', color: 'var(--go)' }}>
          <I.cup />
        </span>
        <h2>{t('notify.ask_title')}</h2>
        <p>{t('notify.ask')}</p>
        {ios ? (
          <p>{t('notify.ios')}</p>
        ) : (
          <Button data-testid="notify.allow" onClick={() => void allow()}>
            {t('notify.allow')}
          </Button>
        )}
        <Button variant="quiet" data-testid="notify.later" onClick={done}>
          {t('notify.later')}
        </Button>
      </div>
    </dialog>
  )
}
