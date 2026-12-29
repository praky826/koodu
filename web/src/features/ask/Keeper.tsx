/** The story keeper: when the echoes do not hold an answer, someone in the family may. Koodu
 *  suggests whom to ask and how; the person who asked changes it, and sends it or does not. */
import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api, ApiError, type Person } from '../../api'
import { useT } from '../../i18n'
import { useLoad } from '../../live'
import { Button, Sheet, toast } from '../../ui'
import { I } from '../../ui/icons'
import { useCalled } from '../../ui/people'
import { Av, Sample } from '../../ui/screen'
import { Words } from '../../ui/Words'
import type { Sent, Turn } from './data'
import { Source } from './parts'

const MAX = 300
type Draft = { people: Person[]; to: string; text: string; why: string; source: string }

export function Keeper({ g, thread, turn, onAgain }: { g: string; thread: string; turn: Turn; onAgain: () => void }) {
  const t = useT()
  const [open, setOpen] = useState(false)
  const [sent, setSent] = useState<Sent[]>(turn.sent)
  useEffect(() => setSent(turn.sent), [turn])
  const told = sent.some((one) => one.echo)
  if (turn.state !== 'none' && turn.state !== 'unsure') return null
  return (
    <div className="ask-keeper">
      {sent.map((one) => (
        <div key={one.id} data-testid="keeper.sent">
          <p className="mu sm">{t(one.echo ? 'ask.keeper_told' : 'ask.keeper_asked', { name: one.to.name })}</p>
          {one.echo ? <Source echo={one.echo} /> : <p dir="auto"><q>{one.text}</q></p>}
        </div>
      ))}
      {told
        ? <Button data-testid="keeper.again" onClick={onAgain}>{t('ask.keeper_again')}</Button>
        : <Button variant={sent.length ? 'ghost' : undefined} data-testid="keeper.open" onClick={() => setOpen(true)}>{t(sent.length ? 'ask.keeper_other' : 'ask.keeper_open')}</Button>}
      {open && <Write g={g} thread={thread} turn={turn} onClose={() => setOpen(false)} onSent={(one) => { setSent((all) => [...all.filter((x) => x.id !== one.id), one]); setOpen(false) }} />}
    </div>
  )
}

function Write({ g, thread, turn, onSent, onClose }: { g: string; thread: string; turn: Turn; onSent: (sent: Sent) => void; onClose: () => void }) {
  const t = useT()
  const [draft, setDraft] = useState<Draft>()
  const [state, setState] = useState<'thinking' | 'ready' | 'nobody' | 'sending'>('thinking')
  const [to, setTo] = useState('')
  const [text, setText] = useState('')
  const [mine, setMine] = useState(false) // changed by hand: another person does not undo that

  const write = useCallback(async (wanted?: string) => {
    setState('thinking')
    try {
      const found = await api<Draft>('POST', `/ask/${thread}/${turn.id}/keeper${wanted ? `?to=${wanted}` : ''}`)
      setDraft(found)
      setTo(found.to)
      setText(found.text)
      setState('ready')
    } catch (error) {
      if (error instanceof ApiError && error.status === 400) return setState('nobody')
      toast(t(error instanceof ApiError && error.status === 429 ? 'ask.too_many' : 'memories.try_again'))
      onClose()
    }
  }, [thread, turn.id]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => void write(), [write])

  const person = draft?.people.find((one) => one.id === to)
  const pick = (id: string) => {
    if (id === to) return
    setTo(id)
    if (!mine) void write(id)
  }
  const send = async () => {
    if (!person || !text.trim()) return
    setState('sending')
    try {
      const { id } = await api<{ id: string }>('POST', `/groups/${g}/requests`, { to, text, turn: turn.id })
      toast(t('ask.keeper_sent', { name: person.name }))
      onSent({ id, to: person, text: text.trim(), echo: null })
    } catch (error) {
      toast(t(error instanceof ApiError && error.status === 429 ? 'ask.keeper_many' : 'memories.try_again'))
      setState('ready')
    }
  }

  return (
    <Sheet title={t('ask.keeper_title')} onClose={onClose}>
      {state === 'nobody' ? <p>{t('ask.keeper_nobody')}</p> : !draft ? (
        <p className="ask-wait" role="status"><i /><i /><i />{t('ask.keeper_thinking')}</p>
      ) : (
        <form className="st" onSubmit={(event) => { event.preventDefault(); void send() }}>
          <div className="chips" role="group" aria-label={t('ask.keeper_who')}>
            {draft.people.map((one) => (
              <button key={one.id} type="button" className={`chip ${one.id === to ? 'on' : ''}`} aria-pressed={one.id === to} disabled={state !== 'ready'} data-testid="keeper.person" onClick={() => pick(one.id)}>{one.name}</button>
            ))}
          </div>
          {state === 'thinking' ? (
            <p className="ask-wait" role="status"><i /><i /><i />{t('ask.keeper_thinking')}</p>
          ) : (
            <>
              {draft.why && draft.to === to && <p className="mu" dir="auto" data-testid="keeper.why">{draft.why}</p>}
              <textarea value={text} maxLength={MAX} rows={5} dir="auto" aria-label={t('ask.keeper_text')} data-testid="keeper.text" onChange={(event) => { setText(event.target.value); setMine(true) }} />
              {draft.source === 'fake' && <Sample source="fake">{t('memories.sample_question')}</Sample>}
              <p className="mu sm">{t('ask.keeper_note', { name: person?.name ?? '' })}</p>
              <Button type="submit" data-testid="keeper.send" disabled={state === 'sending' || !text.trim()}>{t('ask.keeper_send', { name: person?.name ?? '' })}</Button>
            </>
          )}
        </form>
      )}
    </Sheet>
  )
}

export type Waiting = { id: string; group_id: string; group: string; from: Person; text: string; lang: string; at: string }
export const useWaiting = () => useLoad<Waiting[]>('/requests', ['plant'])

/** Questions put to this person, above their echoes. */
export function Requests() {
  const t = useT()
  const navigate = useNavigate()
  const called = useCalled()
  const { data, reload } = useWaiting()
  const [gone, setGone] = useState<string[]>([])
  const aside = async (id: string) => {
    setGone((all) => [...all, id])
    try {
      await api('DELETE', `/requests/${id}`)
    } catch {
      setGone((all) => all.filter((one) => one !== id))
      toast(t('memories.try_again'))
    }
    void reload()
  }
  return data?.filter((one) => !gone.includes(one.id)).map((one) => (
    <section key={one.id} className="cd ask-request" data-testid="request">
      <div className="rw">
        <Av id={one.from.id} name={called(one.from, one.group_id)} size={40} />
        <p className="g"><b>{t('ask.request_from', { name: called(one.from, one.group_id) })}</b><span className="mu sm">{one.group}</span></p>
      </div>
      <Words kind="request" id={one.id} text={one.text} lang={one.lang} style={{ fontSize: '1.1875rem', lineHeight: 1.5 }} />
      <Button data-testid="request.tell" onClick={() => navigate(`/memories/new?g=${one.group_id}`, { state: { request: one } })}><I.mic />{t('ask.request_tell')}</Button>
      <button type="button" className="ask-wrong" data-testid="request.aside" onClick={() => void aside(one.id)}>{t('ask.request_aside')}</button>
    </section>
  ))
}
