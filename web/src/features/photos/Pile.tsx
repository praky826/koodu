/**
 * "New photos" on the group screen: instants and snaps not yet opened. The server gives a
 * picture only once it is opened, so the blurred cards are the bundled samples.
 */
import { api, ApiError, type Group } from '../../api'
import coffee from '../../../../content/demo/coffee.jpg'
import dosa from '../../../../content/demo/dosa.jpg'
import terrace from '../../../../content/demo/terrace.jpg'
import { useT } from '../../i18n'
import { useLoad } from '../../live'
import { toast } from '../../ui'
import { openPhotos, type PhotoCard } from './store'

type Snaps = { items: { kind: string }[] }

const pilePath = (id: string) => `/photos/pile?group_id=${id}`
/** Oldest first. */
const join = (instants: PhotoCard[], snaps: Snaps) =>
  [...instants, ...(snaps.items.filter((item) => item.kind === 'snap') as PhotoCard[])].sort((a, b) =>
    a.sent_at.localeCompare(b.sent_at),
  )

export function Pile({ group }: { group: Group }) {
  const t = useT()
  const instants = useLoad<PhotoCard[]>(pilePath(group.id), ['pile'])
  const snaps = useLoad<Snaps>(`/groups/${group.id}/snaps`, ['snaps'])
  if (!instants.data || !snaps.data) return null
  const count = join(instants.data, snaps.data).length
  if (!count) return <p style={{ marginTop: 8 }}>{t('ui.group.caught_up')}</p>

  const open = () =>
    Promise.all([api<PhotoCard[]>('GET', pilePath(group.id)), api<Snaps>('GET', `/groups/${group.id}/snaps`)]).then(
      ([a, b]) => openPhotos(join(a, b)),
      (problem: ApiError) => toast(t(problem.messageKey)),
    )

  return (
    <>
      <button
        type="button"
        className="pile"
        data-testid="photos.pile"
        aria-label={count === 1 ? t('ui.group.pile_open_one') : t('ui.group.pile_open', { n: count })}
        onClick={open}
      >
        {[dosa, coffee, terrace].map((picture) => (
          <span key={picture}>
            <img className="full lk" src={picture} alt="" />
          </span>
        ))}
        <em>
          {t('ui.group.pile_new', { n: count })}
          <small>{t('ui.group.pile_tap')}</small>
        </em>
      </button>
      <p className="ct sm">{t('ui.group.pile_once')}</p>
    </>
  )
}
