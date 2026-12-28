/**
 * /g/:id/chat : the courtyard's conversation, oldest first: what was written, and the scenes and
 * echoes shared with everyone, with where you write below.
 */
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { api, type ApiError, type GroupWithMembers } from '../../api'
import { emit } from '../../bus'
import { useT } from '../../i18n'
import { useHint, useLoad } from '../../live'
import { Button, toast } from '../../ui'
import { I } from '../../ui/icons'
import { useCalled } from '../../ui/people'
import { Av, Foot, Hd, NoteBar, Scr } from '../../ui/screen'
import { Words } from '../../ui/Words'
import { Talk } from '../connect/Talk'
import { useTitle } from '../memories/memory'
import { playChain, time, usePlayer } from '../memories/voice'
import { useWhen, type Entry, type Page } from './Feed'
import './journal.css'

type Said = Entry & { kind: 'message' | 'moment' | 'memory' }

export function Chat() {
  const t = useT()
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const { data: group, error } = useLoad<GroupWithMembers>(`/groups/${id}`)
  const title = useTitle()
  const player = usePlayer()
  const here = `/g/${id}/chat`
  const called = useCalled()
  const when = useWhen()
  const [said, setSaid] = useState<Said[]>()
  const [more, setMore] = useState(false)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<ApiError>()
  const end = useRef<HTMLDivElement>(null)
  const box = useRef<HTMLInputElement>(null)

  /** The newest ones, or those before `before`, put together with what is here. */
  const load = useCallback(async (before?: string) => {
    try {
      const page = await api<Page>('GET', `/groups/${id}/journal?kind=chat${before ? `&before=${encodeURIComponent(before)}` : ''}`)
      const got = [...page.items].reverse() as Said[]
      setSaid((had) => {
        if (before) return [...got, ...(had ?? [])]
        // Older ones already read stay; the newest page is as the server has it now, so a deleted one goes.
        const older = page.more && got.length ? (had ?? []).filter((one) => one.at < got[0].at) : []
        return [...older, ...got]
      })
      if (before) setMore(page.more)
      else setMore((was) => was || page.more)
      setProblem(undefined)
    } catch (failed) {
      setProblem(failed as ApiError)
    }
  }, [id])
  useEffect(() => void load(), [load])
  useHint((hint) => {
    if (hint.type === 'plant' && hint.group_id === id) void load()
  })
  const last = said?.[said.length - 1]?.id
  /** To the very end, past the space kept for what lies over the foot of the page. */
  const toEnd = () => {
    const page = end.current?.closest('.scr')
    if (page) page.scrollTop = page.scrollHeight
  }
  useEffect(toEnd, [last])

  const send = async (event: FormEvent) => {
    event.preventDefault()
    if (!text.trim() || busy) return
    setBusy(true)
    try {
      await api('POST', `/groups/${id}/messages`, { text })
      setText('')
      await load()
    } catch (failed) {
      toast(t((failed as ApiError).messageKey))
    } finally {
      setBusy(false)
    }
  }
  const remove = (message: string) =>
    api('DELETE', `/groups/${id}/messages/${message}`).then(() => load(), (failed: ApiError) => toast(t(failed.messageKey)))
  const failed = error ?? problem

  return (
    <>
      <Hd
        back={`/g/${id}`}
        title={
          <span className="chat-title">
            <b>{group?.name}</b>
            {group && <span>{t(group.members.length === 1 ? 'journal.person_one' : 'journal.people', { n: group.members.length })}</span>}
          </span>
        }
        right={
          <button type="button" className="rd" aria-label={t('courtyard.do_call')} data-testid="chat.call" onClick={() => emit('open_call', { group_id: id })}><I.vid /></button>
        }
      />
      <Scr pad="4px 16px 170px" data-testid="chat">
        {failed && <p role="alert">{t(failed.messageKey)}</p>}
        {!said && !failed && <div className="skel" style={{ minHeight: 200 }} aria-busy="true" />}
        {said?.length === 0 && <p className="ct" style={{ padding: '28px 0' }}>{t('journal.chat_empty')}</p>}
        {more && said && said.length > 0 && <Button variant="quiet" onClick={() => void load(said[0].at)}>{t('journal.earlier')}</Button>}
        {said?.map((one, i) => (
          <div key={one.id}>
            {(i === 0 || when.key(said[i - 1].at) !== when.key(one.at)) && <h3 className="chat-day">{when.day(one.at)}</h3>}
            <div className={`chat-row ${one.mine ? 'mine' : ''}`} data-testid="chat.message">
              {!one.mine && <Av id={one.by!.id} name={one.by!.name} size={34} />}
              <div className="chat-said">
                <span className="chat-by">
                  <b>{one.mine ? t('ui.common.you') : called(one.by!)}</b>
                  <span>{when.clock(one.at)}</span>
                </span>
                {one.kind === 'message' && (
                  <>
                    <Words kind="message" id={one.message.id} text={one.message.text} lang={one.message.lang} listen={false} style={{ overflowWrap: 'anywhere' }} />
                    {one.mine && <button type="button" className="chat-delete" data-testid="chat.delete" onClick={() => void remove(one.message.id)}>{t('journal.delete')}</button>}
                  </>
                )}
                {one.kind === 'moment' && (
                  <>
                    <button type="button" className="chat-photo" aria-label={t('journal.open_photo', { name: one.moment.from.name })}
                      onClick={() => navigate(`/moments/g/${id}?at=${one.moment.id}`, { state: { from: here } })}>
                      <img src={one.moment.image_url} alt="" onLoad={toEnd} />
                    </button>
                    {one.moment.caption && <Words kind="moment" id={one.moment.id} text={one.moment.caption} lang={one.moment.lang} listen={false} />}
                  </>
                )}
                {one.kind === 'memory' && (
                  <>
                    <button type="button" className="chat-echo" lang={one.memory.lang} dir="auto" onClick={() => navigate(`/memories/${one.memory.id}`, { state: { from: here } })}>
                      {title(one.memory)}
                    </button>
                    {one.memory.audio && (
                      <NoteBar len={time(Math.max(1, one.memory.len))} playing={player.playing === one.memory.id} label={t(player.playing === one.memory.id ? 'memories.stop' : 'memories.play')}
                        onToggle={() => player.playing === one.memory.id ? player.stop() : player.play(one.memory.id, (done) => playChain([`/api/memories/${one.memory.id}/audio`], done))} />
                    )}
                  </>
                )}
              </div>
            </div>
          </div>
        ))}
        <Talk groupId={id} came={toEnd} use={(question) => { setText(question.slice(0, 500)); box.current?.focus() }} />
        <div ref={end} />
      </Scr>
      <Foot>
        <div className="chat-chips" role="group" aria-label={t('courtyard.do')}>
          <button type="button" data-testid="chat.photo" onClick={() => navigate(`/moments/new?g=${id}`, { state: { from: here } })}><I.pic />{t('journal.chip_photo')}</button>
          <button type="button" data-testid="chat.echo" onClick={() => navigate(`/memories/new?g=${id}`, { state: { from: here } })}><I.mic />{t('journal.chip_echo')}</button>
          <button type="button" data-testid="chat.video" onClick={() => emit('open_call', { group_id: id })}><I.vid />{t('journal.chip_call')}</button>
        </div>
        <form className="jr-post" onSubmit={(event) => void send(event)}>
          <input ref={box} type="text" value={text} maxLength={500} enterKeyHint="send" aria-label={t('journal.write')} placeholder={t('journal.write')}
            data-testid="chat.text" onChange={(event) => setText(event.target.value)} />
          <button type="submit" className="rd jr-send" aria-label={t('journal.send')} data-testid="chat.send" disabled={busy || !text.trim()}><I.send /></button>
        </form>
      </Foot>
    </>
  )
}
