/** A group's snaps: others' to open once, your own photos as totals, and the grandparent's words. */
import { useParams } from 'react-router-dom'
import type { Group } from '../../api'
import { Slot } from '../../features'
import { SeeTranslation } from '../../i18n/SeeTranslation'
import { useT } from '../../i18n'
import { useLoad } from '../../live'
import { Header } from '../../ui'
import { openPhotos, type PhotoCard } from './store'

type Item =
  | (PhotoCard & { kind: 'snap' })
  | { id: string; kind: 'sent'; laughs: number; hearts: number }
  | { id: string; kind: 'elder'; elder_name: string; text: string; lang: string; via?: string }

export function Snaps() {
  const t = useT()
  const { id = '' } = useParams()
  const { data: group, error } = useLoad<Group>(`/groups/${id}`)
  const { data } = useLoad<{ items: Item[] }>(`/groups/${id}/snaps`, ['snaps', 'elder'])

  return (
    <>
      <Header title={t('photos.snaps')} back={`/g/${id}`} />
      {error && <p role="alert">{t(error.messageKey)}</p>}
      {group && <Slot name="snaps" group={group} />}
      {data?.items.length === 0 && <p className="hint">{t('photos.empty')}</p>}
      <ul className="list">
        {data?.items.map((item) => (
          <li key={item.id}>
            {item.kind === 'snap' && (
              <button type="button" className="card photos-row" data-testid="photos.snap" onClick={() => openPhotos([item.id])}>
                <span aria-hidden="true">📸</span>
                <b>{t('photos.snap_from', { name: item.from.name })}</b>
              </button>
            )}
            {item.kind === 'sent' && (
              <div className="card photos-row" data-testid="photos.sent">
                <b className="grow">{t('photos.your_photo')}</b>
                <span aria-label={`${t('photos.laugh')} ${item.laughs}`} role="img">😂 {item.laughs}</span>
                <span aria-label={`${t('photos.heart')} ${item.hearts}`} role="img">❤️ {item.hearts}</span>
              </div>
            )}
            {item.kind === 'elder' && (
              <div className="card" data-testid="photos.elder-note">
                <b>{t('photos.from_call', { name: item.elder_name })}</b>
                <p>{item.text}</p>
                <SeeTranslation kind="elder" id={item.id} lang={item.lang} />
                {item.via && <p className="hint">{t('photos.via', { name: item.via })}</p>}
              </div>
            )}
          </li>
        ))}
      </ul>
    </>
  )
}
