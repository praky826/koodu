/** /g/:id/journal : Around the Courtyard, what these people shared and did, newest first, and the
 *  timeline of their scenes and echoes. */
import { useCallback, useEffect, useRef, useState } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { api, type ApiError, type Group } from '../../api'
import type { RouteDef } from '../../features'
import { useT } from '../../i18n'
import { useHint, useLoad } from '../../live'
import { Button } from '../../ui'
import { I } from '../../ui/icons'
import { Hd, Scr } from '../../ui/screen'
import { Chat } from './Chat'
import { NewMessages } from './Recent'
import { Timeline } from './Timeline'
import { Feed, type Entry, type Page } from './Feed'

const KINDS = ['all', 'activities'] as const
const TABS = ['all', 'timeline', 'activities'] as const
type Kind = (typeof KINDS)[number]

function useJournal(group: string, kind: Kind) {
  const [page, setPage] = useState<Page>()
  const [problem, setProblem] = useState<ApiError>()
  const [busy, setBusy] = useState(false)
  const latest = useRef<{ of: string; n: number }>({ of: '', n: 0 })
  const ask = `${group} ${kind}`
  /** Everything read so far again, so that a heart or a reply shows where it was given. */
  const load = useCallback(
    async (more = false) => {
      const again = latest.current.of === ask ? latest.current.n : 0
      if (latest.current.of !== ask) latest.current = { of: ask, n: 0 }
      setBusy(true)
      try {
        const items: Entry[] = []
        let next: Page
        do {
          const before = items.length ? `&before=${encodeURIComponent(items[items.length - 1].at)}` : ''
          next = await api<Page>('GET', `/groups/${group}/journal?kind=${kind}${before}`)
          items.push(...next.items)
        } while (next.more && items.length < again + (more ? 1 : 0))
        if (latest.current.of !== ask) return
        latest.current.n = items.length
        setPage({ items, more: next.more })
        setProblem(undefined)
      } catch (error) {
        setProblem(error as ApiError)
      } finally {
        setBusy(false)
      }
    },
    [ask, group, kind],
  )
  useEffect(() => {
    setPage(undefined)
    void load()
  }, [load])
  useHint((hint) => {
    if (hint.type === 'plant' && hint.group_id === group) void load()
  })
  return { page, problem, busy, load }
}

function Journal() {
  const t = useT()
  const { id = '' } = useParams()
  const [search, setSearch] = useSearchParams()
  const asked = search.get('kind') as (typeof TABS)[number]
  const tab = TABS.includes(asked) ? asked : 'all'
  const { data: group, error } = useLoad<Group>(`/groups/${id}`)
  return (
    <>
      <Hd title={t('journal.title')} back={`/g/${id}`} />
      <Scr pad="6px 20px 130px" data-testid="journal">
        <p>{group?.name}</p>
        {tab === 'all' && <NewMessages group={id} />}
        <div className="tabs" role="group" aria-label={t('journal.filter')}>
          {TABS.map((one) => (
            <button key={one} type="button" aria-pressed={one === tab} data-testid={`journal.kind-${one}`} onClick={() => setSearch(one === 'all' ? {} : { kind: one }, { replace: true })}>
              {t(`journal.kind.${one}`)}
            </button>
          ))}
        </div>
        {error ? <p role="alert">{t(error.messageKey)}</p>
          : tab === 'timeline' ? <Timeline key={id} group={id} />
          : <Latest id={id} name={group?.name} kind={tab} />}
      </Scr>
    </>
  )
}

function Latest({ id, name, kind }: { id: string; name?: string; kind: Kind }) {
  const t = useT()
  const { page, problem, busy, load } = useJournal(id, kind)
  return (
    <>
      {problem && <p role="alert">{t(problem.messageKey)}</p>}
      {!page && !problem && <div className="skel" style={{ minHeight: 300 }} aria-busy="true" />}
      {page?.items.length === 0 && <p style={{ padding: '24px 0' }}>{t('courtyard.empty_recent')}</p>}
      {page && name !== undefined && <Feed items={page.items} group={id} name={name} changed={load} />}
      {page?.more && <Button variant="quiet" disabled={busy} onClick={() => void load(true)}>{t('journal.earlier')}</Button>}
    </>
  )
}

export const routes: RouteDef[] = [
  { path: '/g/:id/journal', Component: Journal },
  { path: '/g/:id/chat', Component: Chat },
]
