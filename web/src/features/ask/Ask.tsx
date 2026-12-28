/** Ask the family's echoes something. The answer comes with the echoes it is from, and with
 *  how it was found. Only the person who asked sees any of it. */
import { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { api, ApiError } from '../../api'
import { useT } from '../../i18n'
import { useLoad } from '../../live'
import { Button, Sheet, toast } from '../../ui'
import { I } from '../../ui/icons'
import { Foot, Hd, Sample, Scr } from '../../ui/screen'
import { day } from '../memories/memory'
import { useCourtyard, useLabel, type MapData, type Step, type Thread, type Turn } from './data'
import { Courtyards, Source } from './parts'

const MAX = 300

export function Ask() {
  const t = useT()
  const { groups, g } = useCourtyard()
  const [search, setSearch] = useSearchParams()
  const id = search.get('t') ?? ''
  const [thread, setThread] = useState<Thread>()
  const [asking, setAsking] = useState('')
  const [text, setText] = useState(search.get('q') ?? '')
  const [past, setPast] = useState(false)
  const list = useRef<HTMLDivElement>(null)

  // Coming back from an echo finds the same conversation.
  useEffect(() => {
    if (!id) return setThread(undefined)
    if (thread?.id === id) return
    api<Thread>('GET', `/ask/${id}`).then(setThread, () => setSearch({ g }, { replace: true }))
  }, [id]) // eslint-disable-line react-hooks/exhaustive-deps
  // In braces: newer browsers give back a promise here, which React would take for a clean-up.
  useEffect(() => {
    const all = list.current?.children
    if (all && all.length > 1) void all[all.length - 1].scrollIntoView({ block: 'start' })
  }, [thread, asking])

  const ask = async (question: string) => {
    const wanted = question.trim()
    if (!wanted || asking || !g) return
    setAsking(wanted)
    setText('')
    try {
      const found = await api<Thread>('POST', `/groups/${g}/ask`, { question: wanted, thread: id || null })
      setThread(found)
      setSearch({ g, t: found.id }, { replace: true })
    } catch (error) {
      setText(wanted)
      toast(t(error instanceof ApiError && error.status === 429 ? 'ask.too_many' : 'ask.failed'))
    } finally {
      setAsking('')
    }
  }
  const turns = id ? (thread?.turns ?? []) : []

  return (
    <>
      <Hd title={t('ask.title')} back="/memories" right={
        <>
          {id && <button type="button" className="rd" aria-label={t('ask.new')} data-testid="ask.new" onClick={() => setSearch({ g })}><I.plus /></button>}
          <button type="button" className="rd" aria-label={t('ask.past')} data-testid="ask.past" onClick={() => setPast(true)}><I.book /></button>
        </>
      } />
      <Scr pad="6px 20px 150px" style={{ '--col': '760px' } as React.CSSProperties}>
        {!id && <Courtyards groups={groups} g={g} choose={(next) => setSearch({ g: next }, { replace: true })} />}
        {groups?.length === 0 && <div className="cd empty"><I.tree /><h3>{t('memories.no_group')}</h3></div>}
        {!turns.length && !asking && g && <Start key={g} g={g} onAsk={ask} />}
        <div ref={list} className="ask-turns" aria-live="polite">
          {turns.map((turn) => <Answered key={turn.id} turn={turn} />)}
          {asking && (
            <article className="st">
              <p className="ask-q" dir="auto">{asking}</p>
              <p className="ask-wait" role="status"><i /><i /><i />{t('ask.looking')}</p>
            </article>
          )}
        </div>
      </Scr>
      <Foot>
        <form className="ask-bar" onSubmit={(event) => { event.preventDefault(); void ask(text) }}>
          <input type="text" value={text} maxLength={MAX} dir="auto" disabled={!g} aria-label={t('ask.box')} placeholder={t(turns.length ? 'ask.more' : 'ask.box')} data-testid="ask.box" onChange={(event) => setText(event.target.value)} />
          <button type="submit" className="ask-send" aria-label={t('ask.send')} data-testid="ask.send" disabled={!text.trim() || !!asking}><I.send /></button>
        </form>
      </Foot>
      {past && <Past g={g} onClose={() => setPast(false)} onOpen={(one) => { setPast(false); setSearch({ g, t: one }) }} onGone={(one) => { if (one === id) setSearch({ g }) }} />}
    </>
  )
}

/** Before the first question: what this is, and three things these echoes do speak of. */
function Start({ g, onAsk }: { g: string; onAsk: (question: string) => void }) {
  const t = useT()
  const label = useLabel()
  const navigate = useNavigate()
  const { data } = useLoad<MapData>(`/groups/${g}/map`, ['plant'])
  const some = data?.all.filter((one) => one.kind !== 'time').slice(0, 3)
  return (
    <div className="st">
      <h1>{t('ask.start')}</h1>
      <p className="mu">{t('ask.start_text')}</p>
      {data && !data.all.length ? (
        <div className="cd empty"><I.book /><h3>{t('ask.nothing')}</h3><p>{t(data.waiting ? 'ask.reading' : 'ask.nothing_text')}</p></div>
      ) : (
        <div className="ask-tries">
          {some?.map((one) => {
            const question = t('ask.try', { name: label(one) })
            return <button key={one.id} type="button" className="cd" data-testid="ask.try" onClick={() => onAsk(question)}>{question}</button>
          })}
        </div>
      )}
      <Button variant="ghost" onClick={() => navigate(`/map?g=${g}`)}>{t('ask.map')}</Button>
    </div>
  )
}

function Answered({ turn }: { turn: Turn }) {
  const t = useT()
  const quoted = turn.state === 'found' && turn.source === 'fake'
  return (
    <article className="st" data-testid="ask.turn">
      <p className="ask-q" dir="auto">{turn.question}</p>
      <div className="cd ask-a">
        {turn.source === 'fake' && turn.state !== 'gone' && <Sample source="fake">{t('ask.sample')}</Sample>}
        {turn.state === 'found' ? (
          <p className="ask-said" dir="auto" data-testid="ask.answer">{quoted ? <q>{turn.answer}</q> : turn.answer}</p>
        ) : (
          <>
            <h3 data-testid="ask.answer">{t(`ask.${turn.state}_title`)}</h3>
            <p style={{ marginTop: 4 }}>{t(`ask.${turn.state}_text`)}</p>
          </>
        )}
        {turn.echoes.length > 0 && (
          <>
            <p className="mu sm ask-from">{t(turn.state === 'found' ? 'ask.from' : 'ask.near')}</p>
            {turn.echoes.map((echo) => <Source key={echo.id} echo={echo} />)}
          </>
        )}
        {turn.steps.length > 0 && <How steps={turn.steps} answered={turn.state === 'found'} />}
      </div>
    </article>
  )
}

function How({ steps, answered }: { steps: Step[]; answered: boolean }) {
  const t = useT()
  const label = useLabel()
  const does = (step: Step) =>
    step.do === 'search' ? t('ask.step_search', { words: step.words })
      : step.do === 'follow' && step.who ? t('ask.step_follow', { name: label(step.who) })
        : t(step.do === 'follow' ? 'ask.step_link' : 'ask.step_replies')
  return (
    <details className="ask-how" data-testid="ask.how">
      <summary>{t('ask.how')}</summary>
      <ol>
        {steps.map((step, n) => (
          <li key={n}>
            <b dir="auto">{does(step)}</b>
            <span className="mu sm">
              {step.found.length
                ? step.found.map((echo) => `${echo.author.name}${echo.title ? `: ${echo.title}` : ''}`).join(' · ')
                : t('ask.step_none')}
            </span>
          </li>
        ))}
        {answered && <li><b>{t('ask.step_check')}</b></li>}
      </ol>
    </details>
  )
}

function Past({ g, onOpen, onGone, onClose }: { g: string; onOpen: (id: string) => void; onGone: (id: string) => void; onClose: () => void }) {
  const t = useT()
  const { data, reload } = useLoad<{ id: string; at: string; question: string }[]>(`/groups/${g}/ask`)
  const remove = async (id: string) => {
    await api('DELETE', `/ask/${id}`).catch(() => toast(t('memories.try_again')))
    onGone(id)
    void reload()
  }
  return (
    <Sheet title={t('ask.past')} onClose={onClose}>
      <p className="mu sm">{t('ask.past_text')}</p>
      {data?.length === 0 && <p>{t('ask.past_none')}</p>}
      {data?.map((one) => (
        <div key={one.id} className="rw ask-past">
          <button type="button" className="g" onClick={() => onOpen(one.id)}><b dir="auto">{one.question}</b><span className="mu sm">{day(one.at)}</span></button>
          <button type="button" className="rd" aria-label={t('ask.remove', { question: one.question })} onClick={() => void remove(one.id)}><I.x /></button>
        </div>
      ))}
    </Sheet>
  )
}
