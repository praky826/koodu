/** Words under a moment. They stay in the courtyard they were written in. */
import { useState, type FormEvent } from 'react'
import { api, type ApiError } from '../../api'
import { useT } from '../../i18n'
import { useLoad, useSync } from '../../live'
import { Button, Sheet, toast } from '../../ui'
import { I } from '../../ui/icons'
import { Words } from '../../ui/Words'
import { ago } from './types'

type Reply = { id: string; name: string; mine: boolean; text: string; lang: string; at: string }

export function Replies({ moment, g, group, onClose }: { moment: string; g: string; group: string; onClose: () => void }) {
  const t = useT()
  const now = useSync()?.world.now
  const { data, reload } = useLoad<Reply[]>(`/moments/${moment}/replies?g=${g}`, ['plant'])
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const failed = (problem: ApiError) => toast(t(problem.messageKey))
  const send = async (event: FormEvent) => {
    event.preventDefault()
    if (!text.trim() || busy) return
    setBusy(true)
    await api('POST', `/moments/${moment}/replies`, { g, text }).then(() => setText(''), failed)
    await reload()
    setBusy(false)
  }
  const undo = (id: string) => api('DELETE', `/moments/${moment}/replies/${id}`).then(reload, failed)
  return (
    <Sheet title={t('moments.reply_title')} onClose={onClose}>
      <p className="sm">{t('moments.reply_who', { group })}</p>
      <ul className="st" style={{ listStyle: 'none', padding: 0 }}>
        {data?.map((reply) => (
          <li key={reply.id} className="cd" style={{ background: 'var(--c2)' }}>
            <div className="rw">
              <span className="g"><b>{reply.mine ? t('ui.common.you') : reply.name}</b> <span className="mu sm">{ago(reply.at, now)}</span></span>
              {reply.mine && <button type="button" className="quest-link" onClick={() => void undo(reply.id)}>{t('moments.reply_undo')}</button>}
            </div>
            <Words kind="moment_reply" id={reply.id} text={reply.text} lang={reply.lang} listen={false} />
          </li>
        ))}
        {data?.length === 0 && <li><p>{t('moments.reply_none')}</p></li>}
      </ul>
      <form className="st" onSubmit={(event) => void send(event)}>
        <input type="text" value={text} maxLength={300} aria-label={t('moments.reply')} placeholder={t('moments.reply_hint')} data-testid="moments.reply-text" onChange={(event) => setText(event.target.value)} />
        <Button type="submit" disabled={busy || !text.trim()} data-testid="moments.reply-send"><I.send />{t('moments.reply_send')}</Button>
      </form>
    </Sheet>
  )
}
