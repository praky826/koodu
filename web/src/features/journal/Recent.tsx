/** The newest of Around the Courtyard, on the group screen itself, with a way to the rest. */
import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../../api'
import { useT } from '../../i18n'
import { useHint } from '../../live'
import { Feed, type Page } from './Feed'

const SHOWN = 3

export function Recent({ group, name }: { group: string; name: string }) {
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
      {page?.items.length === 0 && <p style={{ padding: '10px 0' }}>{t('courtyard.empty_recent')}</p>}
      {page && <Feed items={page.items} group={group} name={name} changed={load} />}
    </section>
  )
}
