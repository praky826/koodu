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
import { useVoice } from '../../ui/Words'
import { day } from '../memories/memory'
import { Agree } from './Agree'
import { Bar } from './Bar'
import { useCourtyard, useLabel, type Asked, type MapData, type Step, type Thread, type Turn } from './data'
import { Keeper } from './Keeper'
import { Courtyards, Source } from './parts'

export function Ask() {
  const t = useT()
  const { groups, g } = useCourtyard()
  const [search, setSearch] = useSearchParams()
  const id = search.get('t') ?? ''
  const [thread, setThread] = useState<Thread>()
  const [asking, setAsking] = useState<Asked & { url?: string }>()
  const [aloud, setAloud] = useState('') // the answer to a spoken question is read out
  const [text, setText] = useState(search.get('q') ?? '')
  const [past, setPast] = useState(false)
  // Shown while this screen is open. The server keeps no photo.
  const [photos, setPhotos] = useState<Record<string, string>>({})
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

  const ask = async (asked: Asked) => {
    if (asking || !g) return false
    const url = asked.photo && URL.createObjectURL(asked.photo)
    setAsking({ ...asked, url })
    try {
      const found = asked.photo
        ? await api<Thread>('POST', `/groups/${g}/ask/photo`, photoForm(asked, id))
        : await api<Thread>('POST', `/groups/${g}/ask`, { question: asked.question, thread: id || null })
      const last = found.turns[found.turns.length - 1]
      if (url) setPhotos((all) => ({ ...all, [last.id]: url }))
      if (asked.spoken) setAloud(last.id)
      setThread(found)
      setSearch({ g, t: found.id }, { replace: true })
      return true
    } catch (error) {
      if (url) URL.revokeObjectURL(url)
      toast(t(error instanceof ApiError && error.status === 429 ? 'ask.too_many' : 'ask.failed'))
      return false
    } finally {
      setAsking(undefined)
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
        {!turns.length && !asking && g && <Start key={g} g={g} onAsk={(question) => void ask({ question })} />}
        <div ref={list} className="ask-turns" aria-live="polite">
          {turns.map((turn) => <Answered key={turn.id} turn={turn} thread={id} photo={photos[turn.id]} aloud={aloud === turn.id} g={g} onAgain={() => void ask({ question: turn.question })} />)}
          {asking && (
            <article className="st">
              <Said question={asking.question} photo={asking.url} />
              <p className="ask-wait" role="status"><i /><i /><i />{t('ask.looking')}</p>
            </article>
          )}
        </div>
      </Scr>
      <Foot>
        <Bar key={g} g={g} first={!turns.length} busy={!!asking} text={text} setText={setText} onAsk={ask} />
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
      <p className="mu sm">{t('ask.goes')}</p>
      <Agree />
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

const photoForm = ({ question, photo }: Asked, thread: string) => {
  const form = new FormData()
  form.append('question', question)
  if (thread) form.append('thread', thread)
  form.append('file', photo!)
  return form
}

function Said({ question, photo }: { question: string; photo?: string }) {
  const t = useT()
  return (
    <div className="ask-q">
      {photo && <img src={photo} alt={t('ask.photo_yours')} />}
      <p dir="auto">{question}</p>
    </div>
  )
}

function Answered({ turn, thread, photo, aloud, g, onAgain }: { turn: Turn; thread: string; photo?: string; aloud: boolean; g: string; onAgain: () => void }) {
  const t = useT()
  const voice = useVoice(() => `/api/ask/${thread}/${turn.id}/audio`, turn.id)
  const listen = () => voice.play(turn.say ?? '', turn.lang || 'en')
  const said = useRef(false)
  useEffect(() => {
    if (!aloud || said.current || !turn.say) return
    said.current = true
    listen()
  }, [aloud]) // eslint-disable-line react-hooks/exhaustive-deps
  const quoted = turn.state === 'found' && turn.source === 'fake'
  return (
    <article className="st" data-testid="ask.turn">
      <Said question={turn.question} photo={photo} />
      <div className="cd ask-a">
        {turn.photo && <p className="mu sm ask-saw">{t('ask.photo_saw', { what: turn.photo })}</p>}
        {turn.source === 'fake' && turn.state !== 'gone' && <Sample source="fake">{t('ask.sample')}</Sample>}
        {turn.state === 'found' ? (
          <p className="ask-said" dir="auto" data-testid="ask.answer">{quoted ? <q>{turn.answer}</q> : turn.answer}</p>
        ) : (
          <>
            <h3 data-testid="ask.answer">{t(turn.near ? 'ask.near_title' : `ask.${turn.state}_title`)}</h3>
            <p style={{ marginTop: 4 }}>{t(turn.near ? 'ask.near_text' : `ask.${turn.state}_text`)}</p>
          </>
        )}
        {turn.say && (
          <button type="button" className="ask-listen" data-testid="ask.listen" aria-pressed={voice.playing} onClick={listen}>
            {voice.playing ? <I.x /> : <I.snd />}
            {t(voice.playing ? 'ui.words.stop' : 'ui.words.listen')}
          </button>
        )}
        {turn.echoes.length > 0 && (
          <>
            {!turn.near && <p className="mu sm ask-from">{t(turn.state === 'found' ? 'ask.from' : 'ask.near')}</p>}
            {turn.echoes.map((echo) => <Source key={echo.id} echo={echo} line={echo.line} />)}
          </>
        )}
        <Keeper g={g} thread={thread} turn={turn} onAgain={onAgain} />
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
        : t(step.do === 'follow' ? 'ask.step_link' : step.do === 'related' ? 'ask.step_related' : 'ask.step_replies')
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
