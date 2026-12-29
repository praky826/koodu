/** "Something to talk about": one topic, more only when asked. It never calls by itself. */
import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { api, type ApiError } from '../../api'
import { emit } from '../../bus'
import { useT } from '../../i18n'
import { usePlants } from '../plant/store'
import { useLoad } from '../../live'
import { Button, Sheet, toast } from '../../ui'
import { I } from '../../ui/icons'
import { Hd, Sample, Scr, Wait } from '../../ui/screen'
import { Words } from '../../ui/Words'

type Topic = {
  id: string
  group_id: string
  category: string
  title: string
  body: string
  starter: string
  follow: string[]
  action: 'call' | 'memory' | 'moment' | 'game'
  lang: string
  source: string
  mine: boolean
  shared: boolean
  /** Written by the team about something going on now. */
  now: boolean
  with: string | null
  reference: { source: string; url: string } | null
  state?: 'open' | 'saved'
}
type Today = { on: boolean; ready: boolean; live: boolean; topics: Topic[] }

const useBegin = () => {
  const navigate = useNavigate()
  return (topic: Topic) => {
    if (topic.action === 'call') emit('open_call', { group_id: topic.group_id })
    if (topic.action === 'memory') navigate(`/memories/new?g=${topic.group_id}&q=${encodeURIComponent(topic.starter)}`)
    if (topic.action === 'moment' || topic.action === 'game') navigate(`/moments/new?g=${topic.group_id}`)
  }
}

function Why({ topic }: { topic: Topic }) {
  const t = useT()
  const what = t(`connect.${topic.category}`).toLocaleLowerCase()
  return <>{topic.with ? t('connect.both', { name: topic.with, what }) : topic.mine ? t('connect.yours', { what }) : t('connect.from_group')}</>
}

function Source({ topic }: { topic: Topic }) {
  const t = useT()
  if (!topic.reference) return null
  return <p className="sm"><a href={topic.reference.url} target="_blank" rel="noopener noreferrer">{t('connect.source', { source: topic.reference.source })}</a></p>
}

/** The question itself, two ways to go on, and what can be done with it. */
function Full({ topic, change }: { topic: Topic; change: () => unknown }) {
  const t = useT()
  const begin = useBegin()
  const act = (step: string, said?: string) =>
    api('POST', `/topics/${topic.id}/${step}`).then(
      () => {
        if (said) toast(t(said))
        return change()
      },
      (problem: ApiError) => toast(t(problem.messageKey)),
    )
  return (
    <>
      <Words kind="topic" id={topic.id} text={topic.starter} lang={topic.lang} style={{ font: '400 1.5rem/1.3 var(--head-font)', color: 'var(--ink)' }} />
      <Button onClick={() => begin(topic)}>{t(`connect.do_${topic.action}`)}</Button>
      <details className="more">
        <summary>{t('connect.then')}</summary>
        <ul style={{ paddingInlineStart: 22, margin: 0 }}>
          {topic.follow.map((one) => <li key={one} style={{ padding: '3px 0' }}>{one}</li>)}
        </ul>
      </details>
      {topic.now && (
        <div>
          <p>{topic.body}</p>
          <Source topic={topic} />
        </div>
      )}
      {!topic.now && (topic.body || topic.reference) && (
        <details className="more">
          <summary>{t('connect.about')}</summary>
          {topic.body && <p>{topic.body}</p>}
          <Source topic={topic} />
        </details>
      )}
      {topic.mine && (
        <div className="two">
          <Button variant="ghost" data-testid="connect.share-topic" onClick={() => void act(topic.shared ? 'unshare' : 'share', topic.shared ? 'connect.unshared' : 'connect.shared')}>
            {t(topic.shared ? 'connect.unshare' : 'connect.share_it')}
          </Button>
          <Button variant="ghost" onClick={() => void act(topic.state === 'saved' ? 'unsave' : 'save', topic.state === 'saved' ? undefined : 'connect.saved')}>
            <I.save style={topic.state === 'saved' ? { fill: 'currentColor' } : undefined} />
            {t(topic.state === 'saved' ? 'connect.kept' : 'connect.save')}
          </Button>
        </div>
      )}
    </>
  )
}

/**
 * The same, as a suggestion at the end of the conversation: use it, pass it over for another,
 * or put it away. Using it only fills the message box; nothing is sent until they send it.
 * `quiet`: people are already talking, so it is one line until it is wanted.
 */
export function Talk({ groupId, quiet, use, came }: { groupId: string; quiet: boolean; use: (question: string) => void; came: () => void }) {
  const t = useT()
  const navigate = useNavigate()
  const { data, reload } = useLoad<Today>(`/groups/${groupId}/topics`)
  const [open, setOpen] = useState<string>()
  const [at, setAt] = useState(0)
  const [busy, setBusy] = useState(false)
  const [closed, setClosed] = useState(quiet)
  const here = !!data
  useEffect(() => {
    if (here) came()
  }, [here]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!data?.on) return null
  if (!data.ready)
    return (
      <button type="button" className="cd rw talk-in" data-testid="connect.start" onClick={() => navigate('/interests', { state: { from: `/g/${groupId}/chat` } })}>
        <span className="tl bloom"><I.chat /></span>
        <b className="g">{t('connect.start')}</b>
        <I.go />
      </button>
    )
  const another = async () => {
    // The ones already there first; after the last of them a new one is asked for, and it comes first.
    if (at + 1 < data.topics.length) return setAt(at + 1)
    setBusy(true)
    await api('POST', `/groups/${groupId}/topics`).then(() => setAt(0), (problem: ApiError) => toast(t(problem.messageKey)))
    await reload()
    setBusy(false)
  }
  const topic = data.topics[at] ?? data.topics[0]
  if (topic && closed)
    return (
      <div className="ct talk-in">
        <button type="button" className="chip" data-testid="connect.show" onClick={() => setClosed(false)}><I.chat />{t('connect.title')}</button>
      </div>
    )
  if (!topic)
    return (
      <div className="ct talk-in">
        <button type="button" className="chip" data-testid="connect.another" disabled={busy} onClick={() => void another()}>{t('connect.title')}</button>
      </div>
    )
  const dismiss = () => api('POST', `/topics/${topic.id}/dismiss`).then(reload, (problem: ApiError) => toast(t(problem.messageKey)))
  const shown = data.topics.find((one) => one.id === open)
  return (
    <div className="cd talk-in" data-testid="connect.card">
      <div className="rw" style={{ gap: 8 }}>
        <span className="g mu sm">{t('connect.title')}</span>
        <Sample source={data.live || topic.now ? topic.source : 'fake'}>{t('connect.sample')}</Sample>
        <button type="button" className="talk-x" aria-label={t('connect.dismiss')} data-testid="connect.dismiss" onClick={() => void dismiss()}><I.x /></button>
      </div>
      {topic.now && <p data-testid="connect.now" className="sm">{t('connect.now', { what: topic.title })}</p>}
      <button type="button" className="talk-q" onClick={() => setOpen(topic.id)}>{topic.starter}</button>
      <p className="mu sm"><Why topic={topic} /></p>
      <div className="rw talk-do">
        <button type="button" className="chip" data-testid="connect.open" onClick={() => use(topic.starter)}><I.chat />{t('connect.open')}</button>
        <button type="button" className="quest-link" data-testid="connect.another" disabled={busy} onClick={() => void another()}>{t('connect.another')}</button>
      </div>
      {shown && <Sheet title={shown.title} onClose={() => setOpen(undefined)}><Full topic={shown} change={reload} /></Sheet>}
    </div>
  )
}

/** /topics/:id : one that somebody put in the courtyard. */
export function One() {
  const t = useT()
  const { id = '' } = useParams()
  const { data, error, reload } = useLoad<Topic>(`/topics/${id}`)
  return (
    <>
      <Hd title={t('connect.title')} back={data ? `/g/${data.group_id}` : '/'} />
      <Scr>
        {error && <p role="alert">{t(error.messageKey)}</p>}
        {data && <div className="st"><h1>{data.title}</h1><p><Why topic={data} /></p><Full topic={data} change={reload} /></div>}
      </Scr>
    </>
  )
}

/** /topics : the ones this person kept. */
export function Kept() {
  const t = useT()
  const navigate = useNavigate()
  const load = useLoad<Topic[]>('/topics/saved')
  const { data } = load
  const plants = usePlants()
  // Topics are kept from a courtyard's chat.
  const chat = () => navigate(plants?.[0] ? `/g/${plants[0].group_id}/chat` : '/')
  return (
    <>
      <Hd title={t('connect.saved_title')} back="/profile" />
      <Scr pad="8px 20px 130px">
        {!data && <Wait load={load} />}
        {data?.length === 0 && (
          <div className="kept-none">
            <span className="kept-cards" aria-hidden="true"><i><I.chat /></i><i><I.save /></i></span>
            <p className="lead">{t('connect.saved_none')}</p>
            <Button onClick={chat}><I.chat />{t('connect.title')}</Button>
            <Button variant="quiet" onClick={() => navigate('/interests')}>{t('connect.enjoy')}</Button>
          </div>
        )}
        {!!data?.length && (
          <div className="list">
            {data.map((topic) => (
              <button key={topic.id} type="button" className="li" onClick={() => navigate(`/topics/${topic.id}`)}>
                <span className="tl"><I.chat /></span>
                <span className="g"><b>{topic.title}</b><span className="mu sm">{topic.starter}</span></span>
                <span className="go"><I.go /></span>
              </button>
            ))}
          </div>
        )}
      </Scr>
    </>
  )
}
