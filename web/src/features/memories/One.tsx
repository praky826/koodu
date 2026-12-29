/** One memory: the recording and the original words first, what Koodu made beside them. */
import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { api, type GroupWithMembers } from '../../api'
import { useAuth } from '../../auth'
import { emit } from '../../bus'
import { getLang, useT } from '../../i18n'
import { useLanguages } from '../../i18n/server'
import { useLoad } from '../../live'
import { Button, Sheet, toast } from '../../ui'
import { I } from '../../ui/icons'
import { fileName } from '../../ui/recorder'
import { useCalled } from '../../ui/people'
import { Av, Foot, Hd, NoteBar, Sample, Scr, Wait } from '../../ui/screen'
import { Words } from '../../ui/Words'
import { useDraft, useLeaving } from './leaving'
import { TEXT_MAX, useDay, useTitle, type Memory, type OneMemory } from './memory'
import { ringPerson } from '../calls/ringPerson'
import { Speak, type Take } from './Speak'
import { newId, playChain, time, usePlayer } from './voice'
import { usePrivacy, Who, type Choice } from './Who'
import './memories.css'

export function One() {
  const { id = '' } = useParams()
  const t = useT()
  const load = useLoad<OneMemory>(`/memories/${id}`, ['plant'])
  const { data: memory, reload } = load
  // Look again soon while the words are being written down.
  const working = memory?.state === 'working' || memory?.replies.some((reply) => reply.state === 'working')
  useEffect(() => {
    if (!working) return
    const timer = setInterval(() => void reload(), 1500)
    return () => clearInterval(timer)
  }, [working, reload])

  if (!memory)
    return (
      <>
        <Hd title={t('memories.one')} back="/memories" />
        <Scr>
          {load.error ? <div className="missing"><I.book /><p>{t('memories.gone')}</p></div> : <Wait load={load} heights={[56, 44, 80, 180]} />}
        </Scr>
      </>
    )
  return <Open key={memory.id} memory={memory} reload={reload} />
}

function Player({ memory }: { memory: Memory }) {
  const t = useT()
  const { playing, play, stop } = usePlayer()
  return (
    <NoteBar
      len={time(Math.max(1, memory.len))}
      playing={!!playing}
      label={t(playing ? 'memories.stop' : 'memories.play')}
      onToggle={() => (playing ? stop() : play('memory', (done) => playChain([`/api/memories/${memory.id}/audio`], done)))}
    />
  )
}

/** The person's own words, or plainly why there are none. */
function Said({ memory }: { memory: Memory }) {
  const t = useT()
  if (memory.state === 'working')
    return (
      <p role="status" style={{ color: 'var(--ink)' }}>
        {t('memories.writing')}
      </p>
    )
  if (!memory.words) return <p>{t(memory.source === 'long' ? 'memories.too_long' : memory.mine ? 'memories.not_written' : 'memories.no_words')}</p>
  return (
    <>
      {memory.kind === 'voice' && memory.source === 'fake' && <Sample source={memory.source}>{t('memories.sample_words')}</Sample>}
      <Words kind="memory" id={memory.id} text={memory.words} lang={memory.lang} className="read" />
    </>
  )
}

function Open({ memory, reload }: { memory: OneMemory; reload: () => Promise<unknown> }) {
  const t = useT()
  const navigate = useNavigate()
  const title = useTitle()
  const day = useDay()
  const called = useCalled()
  const languages = useLanguages()
  const came = useLocation().state as { fresh?: boolean; from?: string } | null
  const fresh = !!came?.fresh
  const { data: group } = useLoad<GroupWithMembers>(`/groups/${memory.group_id}`)
  const [sheet, setSheet] = useState<'who' | 'delete' | 'reply'>()
  const [edit, setEdit] = useState(false)
  const language = languages?.find((one) => one.code === memory.lang)
  const working = memory.state === 'working'
  // A voice story just told is checked once before anything else.
  const opened = useRef(false)
  useEffect(() => {
    if (!fresh || opened.current || working) return
    opened.current = true
    if (memory.kind === 'voice') setEdit(true)
  }, [fresh, working, memory.kind])

  const remove = async () => {
    try {
      await api('DELETE', `/memories/${memory.id}`)
      toast(t('memories.deleted'))
      navigate('/memories', { replace: true })
    } catch {
      toast(t('memories.try_again'))
    }
  }

  const name = memory.mine ? t('ui.common.you') : called(memory.author)
  const seen = usePrivacy(memory, group?.name)
  const row = (
    <>
      <span className="tl">{memory.visibility === 'private' ? <I.lock /> : memory.visibility === 'group' ? <I.users /> : <I.shield />}</span>
      <span className="g">
        <span className="mu sm">{t('memories.seen_by')}</span>
        <b>{seen}</b>
        {memory.to && memory.to.length > 1 && <span className="mu sm">{memory.to.map((one) => one.name).join(', ')}</span>}
      </span>
    </>
  )

  return (
    <>
      <Hd title={t(fresh ? 'memories.saved' : 'memories.one')} back={came?.from ?? '/memories'} />
      <Scr pad="8px 20px 24px">
        <div className="rw">
          <Av id={memory.author.id} name={memory.author.name} size={56} />
          <span className="g">
            <b className="mem-name">{name}</b>
            <span className="mu sm">
              {day(memory.at)}
              {language && <span lang={memory.lang}>{` · ${language.native_name}`}</span>}
            </span>
          </span>
        </div>
        {!edit && <h1 className="mem-title" dir="auto" lang={memory.title ? memory.lang : undefined}>{title(memory)}</h1>}
        {memory.question && (memory.title || edit) && <p style={{ marginTop: 8 }}>{memory.question}</p>}
        {memory.audio && <Player memory={memory} />}
        {edit && !working ? (
          <Edit
            memory={memory}
            done={async () => {
              await reload()
              setEdit(false)
            }}
          />
        ) : (
          <div className="mem-said">
            <Said memory={memory} />
            {memory.mine && !working && (
              <button type="button" className="mem-link" onClick={() => setEdit(true)}>
                <I.pen />{t(memory.words ? 'memories.edit' : 'memories.type_words')}
              </button>
            )}
          </div>
        )}
        {memory.summary && !edit && (
          <div className="mem-aside">
            <p className="sm">{t('memories.summary')}</p>
            <p dir="auto" style={{ color: 'var(--ink)', margin: '4px 0 8px' }}>
              {memory.summary}
            </p>
            <Sample source={memory.source}>{t('memories.sample_summary')}</Sample>
          </div>
        )}
        {memory.replies.length > 0 && (
          <>
            <div className="sec">
              <h2>{t('memories.replies')}</h2>
            </div>
            <div className="list mem-replies">
              {memory.replies.map((reply) => (
                <Reply key={reply.id} reply={reply} reload={reload} />
              ))}
            </div>
          </>
        )}

        <div className="list" style={{ marginTop: 32 }}>
          {memory.mine ? (
            <button type="button" className="li" onClick={() => setSheet('who')}>
              {row}
              <span className="mem-change">{t('memories.change')}</span>
            </button>
          ) : (
            <div className="li">{row}</div>
          )}
        </div>
        {memory.mine && memory.visibility !== 'group' && <p className="sm" style={{ marginTop: 8 }}>{t('memories.no_growth')}</p>}
        {memory.mine && (
          <Button variant="quiet" className="danger" style={{ marginTop: 24 }} onClick={() => setSheet('delete')}>
            {t('memories.delete')}
          </Button>
        )}
      </Scr>
      {!edit && (memory.can_reply || !memory.mine) && (
        <Foot>
          <div className="pair mem-answer">
            {memory.can_reply && (
              <Button variant="ghost" onClick={() => setSheet('reply')}>
                <I.mic />
                {t('memories.reply')}
              </Button>
            )}
            {!memory.mine && (
              <Button variant="call" data-testid="memories.ring" onClick={() => ringPerson({ id: memory.author.id, name, title: memory.title || undefined, group: memory.group_id })}>
                <I.call />{t('calls.call_one', { name })}
              </Button>
            )}
          </div>
        </Foot>
      )}
      {sheet === 'who' && <ChangeWho memory={memory} group={group} onClose={() => setSheet(undefined)} reload={reload} />}
      {sheet === 'reply' && <NewReply memory={memory} name={name} onClose={() => setSheet(undefined)} reload={reload} />}
      {sheet === 'delete' && (
        <Sheet title={t('memories.delete_title')} onClose={() => setSheet(undefined)}
          foot={<Button variant="danger" data-testid="memories.delete" onClick={() => void remove()}>{t('memories.delete_yes')}</Button>}>
          <p>{t('memories.delete_text')}</p>
        </Sheet>
      )}
    </>
  )
}

function Edit({ memory, done }: { memory: Memory; done: () => Promise<void> }) {
  const t = useT()
  const [title, setTitle] = useState(memory.title)
  // A sample is not their words, so it is shown but not offered as their text.
  const sample = memory.kind === 'voice' && memory.source === 'fake'
  const [words, setWords] = useState(sample ? '' : memory.words)
  const [busy, setBusy] = useState(false)
  const save = async () => {
    setBusy(true)
    const change: { title?: string; words?: string } = {}
    if (title !== memory.title) change.title = title
    if (words.trim() && words !== memory.words) change.words = words
    try {
      if (Object.keys(change).length) await api('PATCH', `/memories/${memory.id}`, change)
      await done()
    } catch {
      toast(t('memories.try_again'))
      setBusy(false)
    }
  }
  return (
    <div className="cd st mem-edit">
      <h2>{t('memories.check')}</h2>
      <p>{t(sample ? 'memories.check_sample' : memory.words ? 'memories.check_text' : memory.source === 'long' ? 'memories.too_long' : 'memories.not_written')}</p>
      {sample && (
        <div>
          <Sample source="fake">{t('memories.sample_words')}</Sample>
          <p style={{ marginTop: 6 }}>{memory.words}</p>
        </div>
      )}
      <label>
        {t('memories.edit_title')}
        <input type="text" dir="auto" maxLength={120} value={title} placeholder={memory.question} onChange={(event) => setTitle(event.target.value)} />
      </label>
      <label>
        {t('memories.edit_words')}
        <textarea rows={6} dir="auto" lang={memory.lang} maxLength={TEXT_MAX} value={words} placeholder={t('memories.words_optional')} onChange={(event) => setWords(event.target.value)} />
      </label>
      <Button disabled={busy} data-testid="memories.keep" onClick={() => void save()}>
        {t('memories.keep')}
      </Button>
    </div>
  )
}

function ChangeWho({ memory, group, onClose, reload }: { memory: Memory; group?: GroupWithMembers; onClose: () => void; reload: () => Promise<unknown> }) {
  const t = useT()
  const [who, setWho] = useState<Choice>({ visibility: memory.visibility, to: memory.to?.map((one) => one.id) ?? [] })
  const [busy, setBusy] = useState(false)
  const save = async () => {
    setBusy(true)
    try {
      await api('PATCH', `/memories/${memory.id}`, who)
      if (who.visibility === 'group' && memory.visibility !== 'group') emit('contact', { group_id: memory.group_id, kind: 'memory' })
      await reload()
      onClose()
    } catch {
      toast(t('memories.try_again'))
      setBusy(false)
    }
  }
  return (
    <Sheet title={t('memories.who.title')} onClose={onClose}
      foot={<Button disabled={busy || (who.visibility === 'selected' && !who.to.length)} onClick={() => void save()}>{t('memories.save_change')}</Button>}>
      <p>{t('memories.who.change_text')}</p>
      <Who value={who} onChange={setWho} group={group?.name ?? ''} members={group?.members ?? []} />
    </Sheet>
  )
}

function Reply({ reply, reload }: { reply: Memory; reload: () => Promise<unknown> }) {
  const t = useT()
  const day = useDay()
  const called = useCalled()
  const [sure, setSure] = useState(false)
  const remove = () =>
    api('DELETE', `/memories/${reply.id}`).then(reload, () => toast(t('memories.try_again')))
  return (
    <div className="mem-reply">
      <div className="rw">
        <Av id={reply.author.id} name={reply.author.name} size={44} />
        <span className="g">
          <b className="mem-name">{reply.mine ? t('ui.common.you') : called(reply.author)}</b><span className="mu sm">{day(reply.at)}</span>
        </span>
        {reply.mine && (
          <button type="button" className="mem-link" style={{ color: 'var(--error)' }} onClick={() => (sure ? void remove() : setSure(true))}>
            {t(sure ? 'memories.delete_sure' : 'memories.delete_short')}
          </button>
        )}
      </div>
      {reply.audio && <Player memory={reply} />}
      <div style={{ marginTop: 12 }}>
        <Said memory={reply} />
      </div>
    </div>
  )
}

function NewReply({ memory, name, onClose, reload }: { memory: Memory; name: string; onClose: () => void; reload: () => Promise<unknown> }) {
  const t = useT()
  const [kept, keep] = useDraft<string>(`reply_${memory.id}`)
  const [how, setHow] = useState<'voice' | 'text'>(kept ? 'text' : 'voice')
  const [take, setTake] = useState<Take>()
  const [text, setText] = useState(kept ?? '')
  const [recording, setRecording] = useState(false)
  const [state, setState] = useState<'idle' | 'sending' | 'failed'>('idle')
  const client = useRef(newId())
  const { me } = useAuth()
  const { leave, asking } = useLeaving(recording || !!take, onClose)
  const type = (words: string) => {
    setText(words)
    keep(words.trim() ? words : null)
    changed()
  }
  const send = async () => {
    setState('sending')
    const form = new FormData()
    form.append('g', memory.group_id)
    form.append('client_id', client.current)
    form.append('reply_to', memory.id)
    form.append('kind', how)
    form.append('lang', me?.lang ?? getLang())
    if (how === 'voice' && take) {
      form.append('len_s', String(take.seconds))
      form.append('audio', take.blob, fileName(take.blob, 'reply'))
    } else form.append('text', text)
    try {
      await api('POST', '/memories', form)
      keep(null)
      if (memory.visibility === 'group') emit('contact', { group_id: memory.group_id, kind: 'memory' })
      await reload()
      onClose()
    } catch {
      setState('failed')
    }
  }
  const changed = () => {
    client.current = newId()
    setState('idle')
  }
  return (
    <Sheet title={memory.mine ? t('memories.reply_add') : t('memories.reply_title', { name })} onClose={leave}
      foot={
        <Button disabled={state === 'sending' || recording || (how === 'voice' ? !take : !text.trim())} onClick={() => void send()}>
          {t(state === 'sending' ? 'memories.saving' : 'memories.send_reply')}
        </Button>
      }>
      <p className="sm">{t('memories.reply_text')}</p>
      <div className="sg" role="group" aria-label={t('memories.how')}>
        {(['voice', 'text'] as const).map((kind) => (
          <button key={kind} type="button" aria-pressed={how === kind} disabled={recording} onClick={() => (setHow(kind), changed())}>
            {t(kind === 'voice' ? 'memories.speak' : 'memories.write')}
          </button>
        ))}
      </div>
      {how === 'voice' ? (
        <Speak take={take} onBusy={setRecording} onTake={(next) => (setTake(next), changed())} />
      ) : (
        <textarea rows={4} dir="auto" maxLength={TEXT_MAX} aria-label={t('memories.reply')} value={text} onChange={(event) => type(event.target.value)} />
      )}
      {state === 'failed' && (
        <p className="error" role="alert">
          {t('memories.save_failed')}
        </p>
      )}
      {asking}
    </Sheet>
  )
}
