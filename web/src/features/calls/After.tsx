/** After a recorded call: what it was about, and which of my own words to keep. */
import { useState } from 'react'
import { api, type ApiError } from '../../api'
import { useT } from '../../i18n'
import { useLoad } from '../../live'
import { Button, Sheet, toast } from '../../ui'
import { I } from '../../ui/icons'
import { Sample } from '../../ui/screen'
import { Agree } from '../ask/Agree'
import './calls.css'

type Note = { id: string; about: string; line: string; words: string; rest: number }
type Past = { id: string; ready: boolean; summary: string; source: string; notes: Note[] }

export function AfterCall({ groupId }: { groupId: string }) {
  const t = useT()
  const path = `/groups/${groupId}/call`
  const { data, reload } = useLoad<{ calls: Past[] }>(`${path}/notes`, ['tape', 'call_end'])
  const [open, setOpen] = useState<string>()
  const one = data?.calls[0]
  if (!data || !one) return null
  const shown = data.calls.find((call) => call.id === open)
  const act = (method: 'POST' | 'DELETE', end: string) =>
    api(method, `${path}/tape/${shown!.id}${end}`).then(
      () => { setOpen(undefined); void reload() },
      (problem: ApiError) => toast(t(problem.messageKey)),
    )
  return (
    <>
      <button type="button" className="cd rw" data-testid="calls.after" disabled={!one.ready} onClick={() => setOpen(one.id)}>
        <span className="tl clay"><I.call /></span>
        <span className="g">
          <b>{t(one.ready ? 'calls.after' : 'calls.writing')}</b>
          <span className="mu sm">{t(one.ready ? 'calls.after_text' : 'calls.writing_text')}</span>
        </span>
        {one.ready && <I.go />}
      </button>
      {shown && (
        <Sheet x title={t('calls.after')} onClose={() => setOpen(undefined)}>
          <div className="calls-after">
            {shown.source === 'fake' && <Sample />}
            {shown.summary && <p dir="auto" data-testid="calls.summary">{shown.summary}</p>}
            <p className="mu sm">{t(shown.notes.length ? 'calls.keep_text' : 'calls.nothing')}</p>
            {shown.notes.map((note) => <Pick key={note.id} note={note} path={`${path}/notes/${note.id}`} done={() => void reload()} />)}
            <Agree />
            <Button variant="ghost" data-testid="calls.seen" onClick={() => void act('POST', '/seen')}>{t(shown.notes.length ? 'calls.drop_rest' : 'calls.done')}</Button>
            <Button variant="quiet" data-testid="calls.forget" onClick={() => void act('DELETE', '')}>{t('calls.forget')}</Button>
          </div>
        </Sheet>
      )}
    </>
  )
}

function Pick({ note, path, done }: { note: Note; path: string; done: () => void }) {
  const t = useT()
  const [words, setWords] = useState(note.words)
  const [to, setTo] = useState<'call' | 'courtyard'>('call')
  const [busy, setBusy] = useState(false)
  const act = async (keep: boolean) => {
    setBusy(true)
    try {
      await (keep ? api('POST', `${path}/keep`, { words, to }) : api('DELETE', path))
      if (keep) toast(t('calls.kept'))
      done()
    } catch (problem) {
      toast(t((problem as ApiError).messageKey))
      setBusy(false)
    }
  }
  return (
    <section className="cd" data-testid="calls.note">
      <h3 dir="auto">{note.rest ? t('calls.rest') : note.about || t('calls.you_said')}</h3>
      {note.line && <p dir="auto">{note.line}</p>}
      <label className="sm">{t('calls.words')}
        <textarea dir="auto" rows={note.rest ? 6 : 4} maxLength={4000} value={words} onChange={(event) => setWords(event.target.value)} />
      </label>
      <p className="mu sm" id={`who-${note.id}`}>{t('calls.who')}</p>
      <div className="chips" role="group" aria-labelledby={`who-${note.id}`}>
        {(['call', 'courtyard'] as const).map((who) => (
          <button key={who} type="button" className={`chip ${to === who ? 'on' : ''}`} aria-pressed={to === who} data-testid={`calls.to-${who}`} onClick={() => setTo(who)}>{t(`calls.to_${who}`)}</button>
        ))}
      </div>
      <div className="two">
        <Button disabled={busy || !words.trim()} data-testid="calls.keep" onClick={() => void act(true)}>{t('calls.keep')}</Button>
        <Button variant="ghost" disabled={busy} data-testid="calls.drop" onClick={() => void act(false)}>{t('calls.drop')}</Button>
      </div>
    </section>
  )
}
