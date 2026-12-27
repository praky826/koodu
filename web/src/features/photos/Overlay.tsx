/** Over every screen: Undo, a photo still on its way, and the open photo. */
import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { on } from '../../bus'
import { useT } from '../../i18n'
import { outbox, retry, undo } from './store'
import { Viewer } from './Viewer'

export const cameraPath = (groupId?: string, ritual?: boolean) => {
  const query = new URLSearchParams({ ...(ritual && { ritual: '1' }), ...(groupId && { group: groupId }) })
  return query.size ? `/camera?${query}` : '/camera'
}

export function Overlay() {
  const navigate = useNavigate()
  useEffect(
    () => on('open_camera', ({ group_id, ritual }) => navigate(cameraPath(group_id, ritual))),
    [navigate],
  )
  return (
    <>
      <Outbox />
      <Viewer />
    </>
  )
}

/** An instant shows with Undo. A snap shows only when it has to be sent again. */
function Outbox() {
  const t = useT()
  const items = outbox
    .use()
    .filter((item) => item.shot.kind === 'instant' || item.retried || item.state === 'failed')
  if (!items.length) return null
  return (
    <div className="photos-outbox">
      {items.map((item) => (
        <div key={item.clientId} className="say undo" role="status">
          <span>
            {item.state === 'failed' || (item.state === 'sending' && item.retried)
              ? t('photos.sending')
              : item.shot.kind === 'instant' && item.state !== 'sent'
                ? t('ui.camera.sent_all')
                : t('photos.sent')}
          </span>
          {item.state === 'failed' && (
            <button type="button" onClick={() => retry(item)}>
              {t('photos.retry')}
            </button>
          )}
          {item.state === 'undo' && (
            <button type="button" data-testid="photos.undo" onClick={() => undo(item)}>
              {t('ui.camera.undo')}
            </button>
          )}
        </div>
      ))}
    </div>
  )
}
