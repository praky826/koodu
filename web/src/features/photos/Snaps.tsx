/**
 * For old notifications: others' snaps to open once, your own photos as totals, the
 * grandparent's words, and the text replies to you, which have no other place.
 */
import { useEffect } from 'react'
import { useParams } from 'react-router-dom'
import { api } from '../../api'
import { Slot } from '../../features'
import { useT } from '../../i18n'
import { SeeTranslation } from '../../i18n/SeeTranslation'
import { useLoad } from '../../live'
import { I } from '../../ui/icons'
import { Av, Hd, Li, Scr } from '../../ui/screen'
import { Once } from './Pile'
import { openPhotos, type PhotoCard } from './store'

type Item =
  | (PhotoCard & { kind: 'snap' })
  | { id: string; kind: 'sent'; laughs: number; hearts: number }
  | { id: string; kind: 'elder'; elder_name: string; text: string; lang: string; via?: string }

type Reply = {
  id: string
  from: { id: string; name: string }
  text: string
  lang: string
  on: 'snap' | 'instant' | 'story'
  group_name?: string
}
const ON = { snap: 'photos.yours', instant: 'photos.your_instant', story: 'photos.your_story' }

export function Snaps() {
  const t = useT()
  const { id = '' } = useParams()
  const { data, error } = useLoad<{ items: Item[] }>(`/groups/${id}/snaps`, ['snaps', 'elder'])
  const { data: replies } = useLoad<Reply[]>('/inbox', ['inbox'])
  const count = replies?.length
  useEffect(() => {
    if (count) void api('POST', '/inbox/read').catch(() => {})
  }, [count])

  return (
    <>
      <Hd title={t('photos.snaps')} back={`/g/${id}`} />
      <Scr>
        <p className="mu">{t('photos.tagline')}</p>
        {error && <p role="alert">{t(error.messageKey)}</p>}
        {data?.items.length === 0 && <p>{t('photos.empty')}</p>}
        {data?.items.map((item) =>
          item.kind === 'snap' ? (
            <Li
              key={item.id}
              icon={<Av name={item.from.name} />}
              title={t('photos.snap_from', { name: item.from.name })}
              testid="photos.snap"
              extra={<Once />}
              onClick={() => openPhotos([item])}
            />
          ) : item.kind === 'sent' ? (
            <div key={item.id} className="li" data-testid="photos.sent">
              <I.cam />
              <b className="g">{t('photos.your_photo')}</b>
              <span role="img" aria-label={`${t('ui.viewer.funny')} ${item.laughs}`} className="rw" style={{ gap: 4 }}>
                <I.laugh /> {item.laughs}
              </span>
              <span role="img" aria-label={`${t('ui.viewer.love')} ${item.hearts}`} className="rw" style={{ gap: 4 }}>
                <I.heart /> {item.hearts}
              </span>
            </div>
          ) : (
            <div key={item.id} className="li" data-testid="photos.elder-note">
              <Av name={item.elder_name} />
              <div className="g">
                <b>{t('photos.from_call', { name: item.elder_name })}</b>
                <p style={{ color: 'var(--ink)' }}>{item.text}</p>
                <SeeTranslation kind="elder" id={item.id} lang={item.lang} />
                {item.via && <p className="sm">{t('photos.via', { name: item.via })}</p>}
              </div>
            </div>
          ),
        )}
        {!!count && (
          <>
            <h2 style={{ marginTop: 28 }}>{t('photos.replies')}</h2>
            <p className="sm">{t('photos.replies_hint')}</p>
            {replies!.map((reply) => (
              <div key={reply.id} className="li">
                <Av name={reply.from.name} />
                <div className="g">
                  <b>{reply.from.name}</b>
                  <p className="sm">{[t(ON[reply.on]), reply.group_name].filter(Boolean).join(' · ')}</p>
                  <p style={{ color: 'var(--ink)' }}>{reply.text}</p>
                  <SeeTranslation kind="reply" id={reply.id} lang={reply.lang} />
                  <Slot name="content_menu" kind="reply" id={reply.id} />
                </div>
              </div>
            ))}
          </>
        )}
      </Scr>
    </>
  )
}
