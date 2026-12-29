/** Words under a photo. They stay in the courtyard they were written in. */
import { useRef, useState, type FormEvent } from 'react'
import { api, type ApiError } from '../../api'
import { useT } from '../../i18n'
import { useLoad, useSync } from '../../live'
import { Sheet, toast } from '../../ui'
import { I } from '../../ui/icons'
import { Wait } from '../../ui/screen'
import { Words } from '../../ui/Words'
import { ago } from './types'

type Reply = { id: string; name: string; mine: boolean; text: string; lang: string; at: string }

export function Replies({ moment, g, group, onClose }: { moment: string; g: string; group: string; onClose: () => void }) {
  const t = useT()
  const now = useSync()?.world.now
  const load = useLoad<Reply[]>(`/moments/${moment}/replies?g=${g}`, ['plant'])
  const { data, reload } = load
  const [text, setText] = useState('')
  /** On its way: it already stands in the list, a little fainter. */
  const [sending, setSending] = useState<string>()
  const [gone, setGone] = useState<string[]>([])
  const end = useRef<HTMLLIElement>(null)
  const send = async (event: FormEvent) => {
    event.preventDefault()
    const said = text.trim()
    if (!said || sending) return
    setSending(said)
    setText('')
    requestAnimationFrame(() => end.current?.scrollIntoView({ block: 'nearest' }))
    await api('POST', `/moments/${moment}/replies`, { g, text: said }).then(reload, (problem: ApiError) => {
      setText((typed) => typed || said)
      toast(t(problem.messageKey))
    })
    setSending(undefined)
  }
  const undo = async (id: string) => {
    setGone((was) => [...was, id])
    await api('DELETE', `/moments/${moment}/replies/${id}`).then(reload, (problem: ApiError) => {
      setGone((was) => was.filter((one) => one !== id))
      toast(t(problem.messageKey))
    })
  }
  const shown = data?.filter((reply) => !gone.includes(reply.id))
  return (
    <Sheet
      title={t('moments.reply_title')}
      onClose={onClose}
      foot={
        <form className="write" onSubmit={(event) => void send(event)}>
          <input type="text" value={text} maxLength={300} enterKeyHint="send" aria-label={t('moments.reply')} placeholder={t('moments.reply_hint')} data-testid="moments.reply-text" onChange={(event) => setText(event.target.value)} />
          <button type="submit" className="write-send" aria-label={t('moments.reply_send')} disabled={!!sending || !text.trim()} data-testid="moments.reply-send"><I.send /></button>
        </form>
      }
    >
      <p className="sm">{t('moments.reply_who', { group })}</p>
      {!data && <Wait load={load} heights={[72, 72]} />}
      <ul className="mv-replies">
        {shown?.map((reply) => (
          <li key={reply.id} className={reply.mine ? 'mine' : undefined}>
            <div className="rw">
              <span className="g"><b>{reply.mine ? t('ui.common.you') : reply.name}</b> <span className="mu cap">{ago(reply.at, now)}</span></span>
              {reply.mine && <button type="button" className="quest-link" onClick={() => void undo(reply.id)}>{t('moments.reply_undo')}</button>}
            </div>
            <Words kind="moment_reply" id={reply.id} text={reply.text} lang={reply.lang} listen={false} />
          </li>
        ))}
        {sending && <li ref={end} className="mine faint"><b>{t('ui.common.you')}</b><p>{sending}</p><span className="sr" role="status">{t('moments.sharing')}</span></li>}
        {shown?.length === 0 && !sending && <li className="none"><p>{t('moments.reply_none')}</p></li>}
      </ul>
    </Sheet>
  )
}
