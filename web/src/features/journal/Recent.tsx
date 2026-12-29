/** The newest three of Around the Courtyard, small, on the group screen; the rest, and the
 *  photographs at their full size, are behind "See all". */
import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../../api'
import { useT } from '../../i18n'
import { useHint } from '../../live'
import { I } from '../../ui/icons'
import { useCalled } from '../../ui/people'
import { Av } from '../../ui/screen'
import { useTitle } from '../memories/memory'
import { Days, LineEntry, type Entry, type Line, type Page } from './Feed'
import { useUnread } from './unread'

const SHOWN = 3

/** One line that opens the chat; nothing at all when everything there is read. */
export function NewMessages({ group }: { group: string }) {
  const t = useT()
  const navigate = useNavigate()
  const n = useUnread([group])?.[group]
  if (!n) return null
  return (
    <button type="button" className="jr-chat pop" data-testid="courtyard.new-messages" onClick={() => navigate(`/g/${group}/chat`)}>
      <I.chat />
      <b className="g">{n === 1 ? t('journal.new_messages_one') : t('journal.new_messages', { n })}</b>
      <I.go />
    </button>
  )
}

function Small({ entry, group, at }: { entry: Entry & { kind: 'moment' | 'memory' }; group: string; at: string }) {
  const t = useT()
  const navigate = useNavigate()
  const called = useCalled(group)
  const title = useTitle()
  const photo = entry.kind === 'moment'
  const what = photo ? 'moment' : entry.memory.kind === 'voice' ? 'voice' : 'memory'
  const more = photo ? entry.moment.caption : title(entry.memory)
  const state = { from: `/g/${group}` }
  return (
    <button type="button" className="jr jr-line jr-small" data-testid={`recent.${entry.kind}`}
      onClick={() => (photo ? navigate(`/moments/g/${group}?at=${entry.moment.id}`, { state }) : navigate(`/memories/${entry.memory.id}`, { state }))}>
      <Av id={entry.by!.id} name={entry.by!.name} size={38} />
      <span className="g">
        <span className="jr-what">{t(entry.mine ? `journal.${what}_mine` : `journal.${what}`, { name: called(entry.by!) })}</span>
        {more && <span className="jr-more one" dir="auto" lang={photo ? entry.moment.lang : entry.memory.lang}>{more}</span>}
        <span className="jr-meta">{at}</span>
      </span>
      {photo ? <span className="jr-thumb"><img src={entry.moment.image_url} alt="" loading="lazy" onError={(e) => (e.currentTarget.hidden = true)} /></span>
        : <span className="go"><I.go /></span>}
    </button>
  )
}

export function Recent({ group }: { group: string }) {
  const t = useT()
  const navigate = useNavigate()
  const [page, setPage] = useState<Page>()
  const load = useCallback(
    () => api<Page>('GET', `/groups/${group}/journal?n=${SHOWN}`).then(setPage, () => {}),
    [group],
  )
  useEffect(() => void load(), [load])
  useHint((hint) => {
    if (hint.type === 'plant' && hint.group_id === group) void load()
  })
  return (
    <section data-testid="courtyard.recent">
      <div className="sec" style={{ marginBottom: 0 }}>
        <h2>{t('journal.title')}</h2>
        <button type="button" className="quest-link" data-testid="courtyard.journal" onClick={() => navigate(`/g/${group}/journal`)}>{t('journal.see_all')}</button>
      </div>
      <NewMessages group={group} />
      {page?.items.length === 0 && <p style={{ padding: '10px 0' }}>{t('courtyard.empty_recent')}</p>}
      {page && (
        <Days items={page.items}>
          {(entry, clock) =>
            entry.kind === 'moment' || entry.kind === 'memory' ? <Small entry={entry} group={group} at={clock} />
              : entry.kind === 'message' ? null
              : <LineEntry entry={entry} group={group} clock={clock} />}
        </Days>
      )}
      {page && page.items.length > 0 && (
        <button type="button" className="jr-chat tl-door" data-testid="courtyard.timeline" onClick={() => navigate(`/g/${group}/journal?kind=timeline`)}>
          <I.branch />
          <span className="g"><b>{t('journal.kind.timeline')}</b><span className="mu sm">{t('journal.timeline_text')}</span></span>
          <I.go />
        </button>
      )}
    </section>
  )
}
