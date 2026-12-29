/**
 * /g/:id/chat : the courtyard's conversation, oldest first: what was written, and the scenes and
 * echoes shared with everyone, with where you write below.
 */
import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { api, type ApiError, type GroupWithMembers } from '../../api'
import { useMe } from '../../auth'
import { emit } from '../../bus'
import { useT } from '../../i18n'
import { useHint, useLoad, useSync } from '../../live'
import { Button, toast } from '../../ui'
import { I } from '../../ui/icons'
import { useCalled } from '../../ui/people'
import { Av, Foot, Hd, NoteBar, Scr, Strip, Wait } from '../../ui/screen'
import { Words } from '../../ui/Words'
import { RingGroup } from '../calls/RingGroup'
import { Talk } from '../connect/Talk'
import { useTitle } from '../memories/memory'
import { newId, playChain, time, usePlayer } from '../memories/voice'
import { useWhen, type Entry, type Page } from './Feed'
import { markRead } from './unread'
import './journal.css'

type Said = Entry & { kind: 'message' | 'moment' | 'memory' }
/** Written here and not yet known to be saved. `had`: the messages that were there before. */
type Waiting = { key: string; text: string; had: Set<string>; id?: string; failed?: boolean }

export function Chat() {
  const t = useT()
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const { data: group, error } = useLoad<GroupWithMembers>(`/groups/${id}`)
  const title = useTitle()
  const player = usePlayer()
  const sync = useSync()
  const here = `/g/${id}/chat`
  const me = useMe()
  // Your own message, tapped: only then can it be deleted. With a keyboard, Tab reaches the
  // same button and shows it.
  const [held, setHeld] = useState<string>()
  const hold = (one: string) => ({
    onClick: (e: React.MouseEvent) => { if (!(e.target as Element).closest('button')) setHeld(one) },
    onContextMenu: (e: React.MouseEvent) => { e.preventDefault(); setHeld(one) },
  })
  const [ringing, setRinging] = useState(false)
  const called = useCalled()
  const when = useWhen()
  const [said, setSaid] = useState<Said[]>()
  const [more, setMore] = useState(false)
  const [text, setText] = useState('')
  const [waiting, setWaiting] = useState<Waiting[]>([])
  const [gone, setGone] = useState<string[]>([])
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
      return got
    } catch (failed) {
      setProblem(failed as ApiError)
    }
  }, [id])
  useEffect(() => void load(), [load])
  useHint((hint) => {
    if (hint.type === 'plant' && hint.group_id === id) void load()
  })
  /** To the very end, past the space kept for what lies over the foot of the page. */
  const toEnd = () => {
    const page = end.current?.closest('.scr')
    if (page) page.scrollTop = page.scrollHeight
  }
  const last = said?.[said.length - 1]?.id
  useEffect(toEnd, [last, waiting.length])
  // What is on screen is read, but only while someone is looking at it.
  const newest = said?.[said.length - 1]?.at
  useEffect(() => {
    const read = () => { if (newest && document.visibilityState === 'visible') markRead(me.id, id, newest) }
    read()
    document.addEventListener('visibilitychange', read)
    return () => document.removeEventListener('visibilitychange', read)
  }, [newest, me.id, id])

  /** It stands in the conversation at once, fainter until it is saved. Nothing ever says who read it. */
  const post = async (one: Waiting) => {
    const change = (what: Partial<Waiting>) => setWaiting((all) => all.map((w) => (w.key === one.key ? { ...w, ...what } : w)))
    change({ failed: false })
    try {
      const { id: saved } = await api<{ id: string }>('POST', `/groups/${id}/messages`, { text: one.text })
      change({ id: saved })
      if (await load()) setWaiting((all) => all.filter((w) => w.key !== one.key))
    } catch (failed) {
      change({ failed: true })
      toast(t((failed as ApiError).messageKey))
    }
  }
  const send = (event: FormEvent) => {
    event.preventDefault()
    const one = text.trim()
    if (!one) return
    const next: Waiting = { key: newId(), text: one, had: new Set(said?.map((s) => s.id)) }
    setWaiting((all) => [...all, next])
    setText('')
    box.current?.focus()
    void post(next)
  }
  const drop = (key: string) => setWaiting((all) => all.filter((w) => w.key !== key))
  /** It may have been saved after all, with only the answer lost: look before sending it twice. */
  const again = async (one: Waiting) => {
    const now = await load()
    if (now?.some((s) => s.kind === 'message' && s.mine && s.message.text === one.text && !one.had.has(s.id))) return drop(one.key)
    void post(one)
  }
  const remove = (message: string) => {
    setGone((all) => [...all, message])
    void api('DELETE', `/groups/${id}/messages/${message}`).then(() => load(), (failed: ApiError) => {
      setGone((all) => all.filter((one) => one !== message))
      toast(t(failed.messageKey))
    })
  }

  // One call for everybody: join the one that is open, or first the sheet that rings.
  const open = !!sync?.calls.includes(id)
  const alone = group?.members.length === 1
  const call = () => (open ? emit('open_call', { group_id: id }) : alone ? navigate(`/g/${id}/invite`) : setRinging(true))
  const callName = t(open ? 'calls.join' : alone ? 'courtyard.invite' : 'courtyard.do_call')

  const failed = error ?? problem
  const shown = said?.filter((one) => one.kind !== 'message' || !gone.includes(one.message.id))
  const saved = new Set(said?.map((one) => (one.kind === 'message' ? one.message.id : one.id)))
  const left = waiting.filter((one) => !one.id || !saved.has(one.id))
  const mineLast = shown?.length ? shown[shown.length - 1].mine : false

  return (
    <>
      <Hd
        back={`/g/${id}`}
        title={group?.name}
        small={group && t(group.members.length === 1 ? 'journal.person_one' : 'journal.people', { n: group.members.length })}
        right={
          <button type="button" className="rd ring-disc" aria-label={callName} data-testid="chat.call" onClick={call}>{alone ? <I.link /> : <I.vid />}</button>
        }
      />
      <Scr pad="4px 16px 12px" data-testid="chat" onPointerDown={(e) => { if (held && !(e.target as Element).closest('.chat-delete')) setHeld(undefined) }}>
        {!said && <Wait load={{ error: failed && [403, 404].includes(failed.status) ? failed : undefined, failed: !!failed, reload: () => load() }} heights={[72, 220, 72]} />}
        {said && !shown?.length && !left.length && <div className="missing"><I.chat /><p>{t('journal.chat_empty')}</p></div>}
        {more && said && said.length > 0 && <Button variant="quiet" onClick={() => void load(said[0].at)}>{t('journal.earlier')}</Button>}
        {shown?.map((one, i) => {
          const day = i === 0 || when.key(shown[i - 1].at) !== when.key(one.at)
          const first = day || shown[i - 1].mine !== one.mine || shown[i - 1].by?.id !== one.by?.id
          return (
            <div key={one.id}>
              {day && <h3 className="chat-day">{when.day(one.at)}</h3>}
              <Row mine={one.mine} first={first} face={!one.mine && one.by ? <Av id={one.by.id} name={one.by.name} size={36} /> : undefined}>
                <div className={`chat-said ${held === one.id ? 'held' : ''} ${one.kind === 'moment' ? 'photo' : ''}`} {...(one.mine && one.kind === 'message' ? hold(one.id) : {})}>
                  {one.mine ? <span className="sr">{t('ui.common.you')}</span> : <b className={first ? 'chat-by' : 'sr'}>{called(one.by!)}</b>}
                  {one.kind === 'message' && (
                    <>
                      <Words kind="message" id={one.message.id} text={one.message.text} lang={one.message.lang} listen={false} />
                      {one.mine && <button type="button" className="chat-delete" data-testid="chat.delete" onClick={() => remove(one.message.id)}>{t('journal.delete')}</button>}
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
                      <button type="button" className="chat-story" onClick={() => navigate(`/memories/${one.memory.id}`, { state: { from: here } })}>
                        <span className="tl">{one.memory.kind === 'voice' ? <I.mic /> : <I.book />}</span>
                        <span className="g">
                          <span className="cap">{t(one.memory.kind === 'voice' ? 'memories.a_voice' : 'memories.a_story')}</span>
                          <b lang={one.memory.lang} dir="auto">{title(one.memory)}</b>
                        </span>
                        <I.go />
                      </button>
                      {one.memory.audio && (
                        <NoteBar len={time(Math.max(1, one.memory.len))} playing={player.playing === one.memory.id} label={t(player.playing === one.memory.id ? 'memories.stop' : 'memories.play')}
                          onToggle={() => player.playing === one.memory.id ? player.stop() : player.play(one.memory.id, (done) => playChain([`/api/memories/${one.memory.id}/audio`], done))} />
                      )}
                    </>
                  )}
                  <span className="chat-at">{when.clock(one.at)}</span>
                </div>
              </Row>
            </div>
          )
        })}
        {left.map((one, i) => (
          <Row key={one.key} mine first={i === 0 && !mineLast}>
            <div className={`chat-said ${one.failed ? 'unsent' : 'faint'}`} data-testid="chat.waiting">
              <span className="sr" role="status">{one.failed ? '' : t('moments.sharing')}</span>
              <p dir="auto">{one.text}</p>
              {one.failed && (
                <div className="rw">
                  <button type="button" className="quest-link" data-testid="chat.again" onClick={() => void again(one)}>{t('quest.again')}</button>
                  <button type="button" className="quest-link drop" onClick={() => drop(one.key)}>{t('journal.delete')}</button>
                </div>
              )}
            </div>
          </Row>
        ))}
        {said && <Talk groupId={id} quiet={said.length > 2} came={toEnd} use={(question) => { setText(question.slice(0, 500)); box.current?.focus() }} />}
        <div ref={end} />
      </Scr>
      <Foot>
        <Strip className="chat-chips" role="group" aria-label={t('courtyard.do')}>
          <button type="button" className="chip" data-testid="chat.photo" onClick={() => navigate(`/moments/new?g=${id}`, { state: { from: here } })}><I.pic />{t('journal.chip_photo')}</button>
          <button type="button" className="chip" data-testid="chat.echo" onClick={() => navigate(`/memories/new?g=${id}`, { state: { from: here } })}><I.mic />{t('journal.chip_echo')}</button>
          <button type="button" className="chip to-ring" data-testid="chat.video" onClick={call}>{alone ? <I.link /> : <I.vid />}{open || alone ? callName : t('journal.chip_call')}</button>
        </Strip>
        <form className="write" onSubmit={send}>
          <input ref={box} type="text" value={text} maxLength={500} enterKeyHint="send" aria-label={t('journal.write')} placeholder={t('journal.write')}
            data-testid="chat.text" onChange={(event) => setText(event.target.value)} />
          <button type="submit" className="write-send" aria-label={t('journal.send')} data-testid="chat.send" disabled={!text.trim()}><I.send /></button>
        </form>
      </Foot>
      {ringing && group && <RingGroup id={id} name={group.name} members={group.members} onClose={() => setRinging(false)} />}
    </>
  )
}

/** One bubble in its place: yours on the right, theirs on the left with a face on the first of a run. */
function Row({ mine, first, face, children }: { mine: boolean; first: boolean; face?: ReactNode; children: ReactNode }) {
  return (
    <div className={`chat-row ${mine ? 'mine' : ''} ${first ? 'first' : ''}`} data-testid="chat.message">
      {!mine && <span className="chat-face">{first && face}</span>}
      {children}
    </div>
  )
}
