/** /g/:id/journal : Around the Courtyard, what these people shared and did, newest first. */
import { useCallback, useEffect, useRef, useState } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { api, type ApiError, type Group } from '../../api'
import type { RouteDef } from '../../features'
import { useT } from '../../i18n'
import { useHint, useLoad } from '../../live'
import { Button } from '../../ui'
import { I } from '../../ui/icons'
import { Hd, Scr, Tabs, Wait } from '../../ui/screen'
import { Chat } from './Chat'
import { NewMessages } from './Recent'
import { Feed, type Entry, type Page } from './Feed'

const KINDS = ['all', 'moments', 'memories', 'activities'] as const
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
  const asked = search.get('kind') as Kind
  const kind = KINDS.includes(asked) ? asked : 'all'
  const { data: group, error } = useLoad<Group>(`/groups/${id}`)
  const { page, problem, busy, load } = useJournal(id, kind)
  const failed = error ?? problem
  // Not there for them, or only out of reach just now.
  const gone = failed && [403, 404].includes(failed.status) ? failed : undefined
  return (
    <>
      <Hd title={t('journal.title')} small={group?.name} back={`/g/${id}`} />
      <Scr pad="0 20px 130px" data-testid="journal">
        <Tabs
          className="jr-tabs"
          value={kind}
          label={t('journal.filter')}
          options={KINDS.map((one) => ({ key: one, label: t(`journal.kind.${one}`), testid: `journal.kind-${one}` }))}
          onPick={(one) => setSearch(one === 'all' ? {} : { kind: one }, { replace: true })}
        />
        <NewMessages group={id} />
        {!page && <Wait key={kind} load={{ error: gone, failed: !!failed, reload: load }} heights={[300, 160]} />}
        {page?.items.length === 0 && <div className="missing"><I.leaf /><p>{t('courtyard.empty_recent')}</p></div>}
        {page && group && <Feed items={page.items} group={id} name={group.name} changed={load} />}
        {page?.more && <Button variant="quiet" disabled={busy} onClick={() => void load(true)}>{t('journal.earlier')}</Button>}
      </Scr>
    </>
  )
}

export const routes: RouteDef[] = [
  { path: '/g/:id/journal', Component: Journal },
  { path: '/g/:id/chat', Component: Chat },
]
