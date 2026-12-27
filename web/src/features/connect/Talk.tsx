/** "Something to talk about": one topic, more only when asked. It never calls by itself. */
import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { api, type ApiError } from '../../api'
import { emit } from '../../bus'
import { useT } from '../../i18n'
import { useLoad } from '../../live'
import { Button, Sheet, toast } from '../../ui'
import { I } from '../../ui/icons'
import { Hd, Sample, Scr } from '../../ui/screen'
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
    if (topic.action === 'moment') navigate(`/moments/new?g=${topic.group_id}`)
    if (topic.action === 'game') navigate(`/play/new?g=${topic.group_id}`)
  }
}

function Why({ topic }: { topic: Topic }) {
  const t = useT()
  const what = t(`connect.${topic.category}`)
  return <>{topic.with ? t('connect.both', { name: topic.with, what }) : topic.mine ? t('connect.yours', { what }) : t('connect.from_group')}</>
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
      {topic.body && <p>{topic.body}</p>}
      <div className="cd" style={{ background: 'var(--c2)' }}>
        <span className="mu sm">{t('connect.ask')}</span>
        <Words kind="topic" id={topic.id} text={topic.starter} lang={topic.lang} style={{ fontSize: 21, fontWeight: 600, color: 'var(--ink)', marginTop: 4 }} />
      </div>
      <p className="sm">{t('connect.then')}</p>
      <ul style={{ paddingInlineStart: 22, margin: 0 }}>
        {topic.follow.map((one) => <li key={one} style={{ padding: '3px 0' }}>{one}</li>)}
      </ul>
      {topic.reference && (
        <p className="sm"><a href={topic.reference.url} target="_blank" rel="noopener noreferrer">{t('connect.source', { source: topic.reference.source })}</a></p>
      )}
      <Button onClick={() => begin(topic)}>{t(`connect.do_${topic.action}`)}</Button>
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

export function Talk({ groupId }: { groupId: string }) {
  const t = useT()
  const navigate = useNavigate()
  const { data, reload } = useLoad<Today>(`/groups/${groupId}/topics`)
  const [open, setOpen] = useState<string>()
  const [more, setMore] = useState(false)
  const [busy, setBusy] = useState(false)
  if (!data?.on) return null
  const head = <div className="sec"><h2>{t('connect.title')}</h2></div>
  if (!data.ready)
    return (
      <>
        {head}
        <button type="button" className="cd rw" data-testid="connect.start" onClick={() => navigate('/interests')}>
          <span className="tl bloom"><I.chat /></span>
          <span className="g"><b>{t('connect.start')}</b><span className="mu sm">{t('connect.start_text')}</span></span>
          <I.go />
        </button>
      </>
    )
  const another = async () => {
    setBusy(true)
    await api('POST', `/groups/${groupId}/topics`).then(() => setMore(true), (problem: ApiError) => toast(t(problem.messageKey)))
    await reload()
    setBusy(false)
  }
  const [first, ...rest] = data.topics
  const shown = data.topics.find((one) => one.id === open)
  if (!first)
    return (
      <>
        {head}
        <div className="cd rw"><p className="g">{t('connect.none')}</p><button type="button" className="chip" disabled={busy} onClick={() => void another()}>{t('connect.another')}</button></div>
      </>
    )
  const dismiss = (topic: Topic) => api('POST', `/topics/${topic.id}/dismiss`).then(reload, (problem: ApiError) => toast(t(problem.messageKey)))
  return (
    <>
      {head}
      <div className="cd" data-testid="connect.card">
        <div className="rw" style={{ gap: 8, flexWrap: 'wrap' }}>
          <span className="chip">{t(`connect.${first.category}`)}</span>
          <span className="g"><Sample source={data.live ? first.source : 'fake'}>{t('connect.sample')}</Sample></span>
          <button type="button" className="rd" style={{ background: 'none', boxShadow: 'none' }} aria-label={t('connect.dismiss')} onClick={() => void dismiss(first)}><I.x /></button>
        </div>
        <h3 style={{ marginTop: 6 }}>{first.title}</h3>
        <p style={{ marginTop: 4 }}><Why topic={first} /></p>
        <div className="two" style={{ marginTop: 14 }}>
          <Button variant="ghost" data-testid="connect.open" onClick={() => setOpen(first.id)}><I.chat />{t('connect.open')}</Button>
          <Button variant="quiet" disabled={busy} data-testid="connect.another" onClick={() => void another()}>{t('connect.another')}</Button>
        </div>
        {more && rest.map((topic) => (
          <button key={topic.id} type="button" className="li" style={{ minHeight: 64 }} onClick={() => setOpen(topic.id)}>
            <span className="g"><b style={{ fontSize: 18 }}>{topic.title}</b><span className="mu sm">{t(`connect.${topic.category}`)}</span></span>
            <span className="go"><I.go /></span>
          </button>
        ))}
      </div>
      {shown && <Sheet title={shown.title} onClose={() => setOpen(undefined)}><Full topic={shown} change={reload} /></Sheet>}
    </>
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
  const { data } = useLoad<Topic[]>('/topics/saved')
  return (
    <>
      <Hd title={t('connect.saved_title')} back="/profile" />
      <Scr pad="0 18px 130px">
        {data?.length === 0 && <div className="cd empty"><I.save /><p>{t('connect.saved_none')}</p></div>}
        {data?.map((topic) => (
          <button key={topic.id} type="button" className="li" onClick={() => navigate(`/topics/${topic.id}`)}>
            <span className="tl bloom"><I.chat /></span>
            <span className="g"><b>{topic.title}</b><span className="mu sm">{topic.starter}</span></span>
          </button>
        ))}
      </Scr>
    </>
  )
}
