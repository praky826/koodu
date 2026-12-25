/** Over every screen: the camera button, the pile, replies, the open photo and Undo. */
import { useEffect, useState } from 'react'
import { matchPath, useLocation, useNavigate } from 'react-router-dom'
import { api, ApiError } from '../../api'
import { on } from '../../bus'
import { Slot } from '../../features'
import { SeeTranslation } from '../../i18n/SeeTranslation'
import { useT } from '../../i18n'
import { useLoad, useSync } from '../../live'
import { Sheet, toast } from '../../ui'
import { openPhotos, outbox, retry, undo, type PhotoCard } from './store'
import { Viewer } from './Viewer'

const NO_BUTTONS = ['/stories', '/camera', '/language', '/setup']

export const cameraPath = (groupId?: string, ritual?: boolean) => {
  const query = new URLSearchParams({ ...(ritual && { ritual: '1' }), ...(groupId && { group: groupId }) })
  return query.size ? `/camera?${query}` : '/camera'
}

export function Overlay() {
  const t = useT()
  const navigate = useNavigate()
  const { pathname } = useLocation()

  useEffect(
    () => on('open_camera', ({ group_id, ritual }) => navigate(cameraPath(group_id, ritual))),
    [navigate],
  )

  const groupId = (matchPath('/g/:id', pathname) ?? matchPath('/g/:id/snaps', pathname))?.params.id
  return (
    <>
      {!NO_BUTTONS.includes(pathname) && (
        <>
          <Replies always={pathname === '/'} />
          <button
            type="button"
            className="photos-fab photos-shoot"
            data-testid="photos.shoot"
            aria-label={t('photos.camera')}
            onClick={() => navigate(cameraPath(groupId), { state: { from: pathname } })}
          >
            <span aria-hidden="true">📷</span>
          </button>
          <Pile groupId={groupId} />
        </>
      )}
      <Outbox />
      <Viewer />
    </>
  )
}

/** Silent: it only appears and counts. */
function Pile({ groupId }: { groupId?: string }) {
  const t = useT()
  const path = groupId ? `/photos/pile?group_id=${groupId}` : '/photos/pile'
  const { data } = useLoad<PhotoCard[]>(path, ['pile'])
  if (!data?.length) return null
  const open = () =>
    api<PhotoCard[]>('GET', path).then(
      (cards) => openPhotos(cards.map((card) => card.id)),
      (problem: ApiError) => toast(t(problem.messageKey)),
    )
  return (
    <button
      type="button"
      className="photos-fab photos-pile"
      data-testid="photos.pile"
      aria-label={t('photos.instants', { n: data.length })}
      onClick={open}
    >
      <span aria-hidden="true">📸</span>
      <b>{data.length}</b>
    </button>
  )
}

type Reply = {
  id: string
  from: { id: string; name: string }
  text: string
  lang: string
  on: 'snap' | 'instant' | 'story'
  group_name?: string
}
const ON = { snap: 'photos.yours', instant: 'photos.your_instant', story: 'photos.your_story' }

function Replies({ always }: { always: boolean }) {
  const t = useT()
  const unread = useSync()?.inbox ?? 0
  const [replies, setReplies] = useState<Reply[]>()
  const open = () =>
    api<Reply[]>('GET', '/inbox').then(
      (found) => {
        setReplies(found)
        void api('POST', '/inbox/read').catch(() => {})
      },
      (problem: ApiError) => toast(t(problem.messageKey)),
    )
  return (
    <>
      {(always || unread > 0) && (
        <button
          type="button"
          className="photos-fab photos-inbox"
          data-testid="photos.inbox"
          aria-label={`${t('photos.replies')} ${unread || ''}`.trim()}
          onClick={open}
        >
          <span aria-hidden="true">💬</span>
          {unread > 0 && <b>{unread}</b>}
        </button>
      )}
      {replies && (
        <Sheet title={t('photos.replies')} onClose={() => setReplies(undefined)}>
          <ul className="list">
            {replies.map((reply) => (
              <li key={reply.id} className="card">
                <b>{reply.from.name}</b>
                <p className="hint">
                  {[t(ON[reply.on]), reply.group_name].filter(Boolean).join(' · ')}
                </p>
                <p>{reply.text}</p>
                <SeeTranslation kind="reply" id={reply.id} lang={reply.lang} />
                <Slot name="content_menu" kind="reply" id={reply.id} />
              </li>
            ))}
          </ul>
          <p className="hint">{t('photos.replies_hint')}</p>
        </Sheet>
      )}
    </>
  )
}

function Outbox() {
  const t = useT()
  const items = outbox.use()
  if (!items.length) return null
  return (
    <div className="photos-outbox">
      {items.map((item) => (
        <div key={item.clientId} className="photos-note" role="status">
          <span>{item.state === 'sending' || item.state === 'failed' ? t('photos.sending') : t('photos.sent')}</span>
          {item.state === 'failed' && (
            <button type="button" onClick={() => retry(item)}>
              {t('photos.retry')}
            </button>
          )}
          {item.state === 'undo' && (
            <button type="button" data-testid="photos.undo" onClick={() => undo(item)}>
              {t('photos.undo')}
            </button>
          )}
        </div>
      ))}
    </div>
  )
}
