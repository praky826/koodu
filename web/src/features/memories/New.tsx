/** Tell a story: one question, your voice or your words, then who can see it. */
import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { api, type Group, type GroupWithMembers } from '../../api'
import { useAuth } from '../../auth'
import { emit } from '../../bus'
import { getLang, useT } from '../../i18n'
import { useLanguages } from '../../i18n/server'
import { useLoad } from '../../live'
import { Button, toast } from '../../ui'
import { I } from '../../ui/icons'
import { fileName } from '../../ui/recorder'
import { Foot, Hd, Listen, Sample, Scr } from '../../ui/screen'
import { TEXT_MAX, type Asked, type Memory } from './memory'
import { Speak, type Take } from './Speak'
import { newId } from './voice'
import { Who, type Choice } from './Who'
import './memories.css'

export function New() {
  const [search] = useSearchParams()
  const { data: groups } = useLoad<Group[]>('/groups')
  const t = useT()
  const [g, setG] = useState(search.get('g') ?? '')
  const navigate = useNavigate()
  const group = groups?.find((one) => one.id === g) ?? (groups?.length === 1 ? groups[0] : undefined)

  if (!groups)
    return (
      <>
        <Hd title={t('memories.new')} back="/memories" />
        <Scr>
          <div className="skel" />
        </Scr>
      </>
    )
  if (!group)
    return (
      <>
        <Hd title={t('memories.new')} back="/memories" />
        <Scr pad="6px 16px 30px">
          <h1>{t(groups.length ? 'memories.for' : 'memories.no_group')}</h1>
          <p style={{ margin: '8px 0 18px' }}>{t(groups.length ? 'memories.for_text' : 'memories.no_group_text')}</p>
          <div className="st">
            {groups.map((one) => (
              <button key={one.id} type="button" className="cd rw" onClick={() => setG(one.id)}>
                <span className="tl">
                  <I.pot />
                </span>
                <b className="g" style={{ fontSize: 20 }}>
                  {one.name}
                </b>
                <I.go />
              </button>
            ))}
          </div>
          {!groups.length && <Button onClick={() => navigate('/')}>{t('ui.common.done')}</Button>}
        </Scr>
      </>
    )
  return <Story key={group.id} group={group} given={search.get('q') ?? ''} />
}

function Story({ group, given }: { group: Group; given: string }) {
  const t = useT()
  const navigate = useNavigate()
  const { me } = useAuth()
  const languages = useLanguages()
  const { data: full } = useLoad<GroupWithMembers>(`/groups/${group.id}`)
  const [asked, setAsked] = useState<Asked | undefined>(given ? { question: given, source: '', depth: 0, open: [] } : undefined)
  const [asking, setAsking] = useState<'no' | 'yes' | 'failed'>('no')
  const [depth, setDepth] = useState(0)
  const [how, setHow] = useState<'voice' | 'text'>('voice')
  const [take, setTake] = useState<Take>()
  const [busy, setBusy] = useState(false)
  const [text, setText] = useState('')
  const [lang, setLang] = useState(me?.lang ?? getLang())
  const [who, setWho] = useState<Choice>()
  const [step, setStep] = useState<'tell' | 'who'>('tell')
  const [saving, setSaving] = useState<'no' | 'yes' | 'failed'>('no')
  const skipped = useRef<string[]>(given ? [given] : [])
  const client = useRef(newId())
  const gone = useRef(false)
  useEffect(() => {
    gone.current = false
    return () => {
      gone.current = true
    }
  }, [])

  const ask = useCallback(
    async (wanted: number) => {
      setAsking('yes')
      const query = new URLSearchParams({ g: group.id, depth: String(wanted) })
      skipped.current.slice(-10).forEach((question) => query.append('skip', question))
      try {
        const found = await api<Asked>('GET', `/memories/question?${query}`)
        if (gone.current) return
        skipped.current.push(found.question)
        setAsked(found)
        setDepth(found.depth)
        setAsking('no')
      } catch {
        if (!gone.current) setAsking('failed')
      }
    },
    [group.id],
  )
  useEffect(() => {
    if (!given) void ask(0)
  }, [ask, given])

  const pickDepth = (wanted: number) => {
    // A question given by a link has not told us yet what is open.
    if (asked?.open.length && !asked.open[wanted]) return toast(t('memories.locked'))
    void ask(wanted)
  }

  const ready = how === 'voice' ? !!take && !busy : !!text.trim()
  const canSave = who && (who.visibility !== 'selected' || who.to.length > 0)

  const save = async () => {
    if (!who || !canSave) return
    setSaving('yes')
    const form = new FormData()
    form.append('g', group.id)
    form.append('client_id', client.current)
    form.append('question', asked?.question ?? '')
    form.append('kind', how)
    form.append('lang', lang)
    form.append('visibility', who.visibility)
    form.append('to', JSON.stringify(who.to))
    if (how === 'voice' && take) {
      form.append('len_s', String(take.seconds))
      form.append('audio', take.blob, fileName(take.blob, 'memory'))
    } else form.append('text', text)
    try {
      const saved = await api<Memory>('POST', '/memories', form)
      if (who.visibility === 'group') emit('contact', { group_id: group.id, kind: 'memory' })
      if (!gone.current) navigate(`/memories/${saved.id}`, { replace: true, state: { fresh: true } })
    } catch {
      if (!gone.current) setSaving('failed')
    }
  }
  const changed = () => {
    client.current = newId() // a changed story is a new one, even after a failed try
    setSaving('no')
  }

  if (step === 'who')
    return (
      <>
        <Hd title={t('memories.step', { n: 2 })} back={() => setStep('tell')} />
        <Scr pad="6px 16px 140px">
          <h1>{t('memories.who.title')}</h1>
          <p style={{ margin: '8px 0 18px' }}>{t('memories.who.text')}</p>
          <Who
            value={who}
            group={group.name}
            members={full?.members ?? []}
            onChange={(choice) => {
              setWho(choice)
              changed()
            }}
          />
          {saving === 'failed' && (
            <p className="error" role="alert" style={{ marginTop: 16 }}>
              {t('memories.save_failed')}
            </p>
          )}
        </Scr>
        <Foot>
          <Button data-testid="memories.save" disabled={!canSave || saving === 'yes'} onClick={() => void save()}>
            {t(saving === 'yes' ? 'memories.saving' : 'memories.save')}
          </Button>
        </Foot>
      </>
    )

  return (
    <>
      <Hd title={t('memories.step', { n: 1 })} back="/memories" right={asked && <Listen text={asked.question} />} />
      <Scr pad="6px 16px 140px">
        <div className="sg" role="group" aria-label={t('memories.depth')}>
          {[0, 1, 2].map((n) => {
            const locked = !!asked?.open.length && !asked.open[n]
            return (
              <button key={n} type="button" className={depth === n ? 'on' : ''} aria-pressed={depth === n} disabled={asking === 'yes' || busy} onClick={() => pickDepth(n)}>
                {t(`memories.depth_${n}`)}
                {locked && <I.lock className="mem-lock" />}
                {locked && <span className="mem-only">{t('memories.is_locked')}</span>}
              </button>
            )
          })}
        </div>
        <div className="cd mem-ask" aria-live="polite">
          <p className="sm">{t('memories.for_group', { group: group.name })}</p>
          {asking === 'failed' && !asked ? (
            <p style={{ color: 'var(--ink)', margin: '8px 0' }}>{t('memories.ask_failed')}</p>
          ) : (
            <h1 style={{ fontSize: 30, marginTop: 6, opacity: asking === 'yes' ? 0.45 : 1, minHeight: 64 }}>{asked?.question ?? t('memories.thinking')}</h1>
          )}
          <div className="rw" style={{ marginTop: 8, flexWrap: 'wrap', justifyContent: 'space-between' }}>
            <button type="button" className="mem-link" disabled={asking === 'yes' || busy} onClick={() => void ask(depth)}>
              <I.flip />
              {t(asking === 'failed' ? 'ui.share.retry' : 'memories.another')}
            </button>
            <Sample source={asked?.source}>{t('memories.sample_question')}</Sample>
          </div>
        </div>
        <div className="sg" role="group" aria-label={t('memories.how')} style={{ marginTop: 14 }}>
          {(['voice', 'text'] as const).map((kind) => (
            <button
              key={kind}
              type="button"
              className={how === kind ? 'on' : ''}
              aria-pressed={how === kind}
              disabled={busy}
              onClick={() => {
                setHow(kind)
                changed()
              }}
            >
              {t(kind === 'voice' ? 'memories.speak' : 'memories.write')}
            </button>
          ))}
        </div>
        <label style={{ margin: '16px 0' }}>
          {t(how === 'voice' ? 'memories.lang_speak' : 'memories.lang_write')}
          <select value={lang} onChange={(event) => (setLang(event.target.value), changed())}>
            {(languages ?? [{ code: lang, native_name: lang, english_name: '' }]).map((one) => (
              <option key={one.code} value={one.code}>
                {one.native_name === one.english_name || !one.english_name ? one.native_name : `${one.native_name} (${one.english_name})`}
              </option>
            ))}
          </select>
        </label>
        {how === 'voice' ? (
          <Speak
            take={take}
            onBusy={setBusy}
            onTake={(next) => {
              setTake(next)
              changed()
            }}
          />
        ) : (
          <textarea
            rows={7}
            dir="auto"
            lang={lang}
            maxLength={TEXT_MAX}
            aria-label={t('memories.your_story')}
            placeholder={t('memories.placeholder')}
            value={text}
            onChange={(event) => (setText(event.target.value), changed())}
          />
        )}
      </Scr>
      {ready && (
        <Foot>
          <Button data-testid="memories.next" onClick={() => setStep('who')}>
            {t('memories.next')}
          </Button>
        </Foot>
      )}
    </>
  )
}
