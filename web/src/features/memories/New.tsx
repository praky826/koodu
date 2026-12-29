/** Tell a story: one question, your voice or your words, then who can see it. */
import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { api, type Group, type GroupWithMembers } from '../../api'
import { useAuth } from '../../auth'
import { emit } from '../../bus'
import { getLang, useT } from '../../i18n'
import { useLanguages } from '../../i18n/server'
import { useLoad } from '../../live'
import { Button } from '../../ui'
import { I } from '../../ui/icons'
import { Mini } from '../../ui/plant/stage'
import { fileName } from '../../ui/recorder'
import { Foot, Hd, Listen, Sample, Scr, useBack, useNewHeading, Wait } from '../../ui/screen'
import { usePlants } from '../plant/store'
import { Bars, Booth } from './Booth'
import { useDraft, useLeaving } from './leaving'
import { TEXT_MAX, type Asked, type Memory } from './memory'
import { Speak, type Take } from './Speak'
import { newId } from './voice'
import { Who, type Choice } from './Who'
import './memories.css'

export function New() {
  const [search] = useSearchParams()
  const load = useLoad<Group[]>('/groups')
  const { data: groups } = load
  const plants = usePlants()
  const t = useT()
  const [g, setG] = useState(search.get('g') ?? '')
  const navigate = useNavigate()
  const group = groups?.find((one) => one.id === g) ?? (groups?.length === 1 ? groups[0] : undefined)
  if (group) return <Story key={group.id} group={group} given={search.get('q') ?? ''} />
  return (
    <>
      <Hd title={t('memories.new')} back="/memories" />
      <Scr pad="12px 20px 32px">
        {!groups ? <Wait load={load} heights={[36, 168, 168]} /> : (
          <>
            <h1>{t(groups.length ? 'memories.for' : 'memories.no_group')}</h1>
            <p style={{ margin: '8px 0 20px' }}>{t(groups.length ? 'memories.for_text' : 'memories.no_group_text')}</p>
            <div className="mem-yards">
              {groups.map((one) => {
                const plant = plants?.find((p) => p.group_id === one.id)
                return (
                  <button key={one.id} type="button" className="mem-yard" onClick={() => setG(one.id)}>
                    {plant ? <Mini plant={plant} w="100%" h={148} /> : <span className="mini" style={{ width: '100%', height: 148 }} />}
                    <b>{one.name}</b>
                  </button>
                )
              })}
            </div>
            {!groups.length && <Button onClick={() => navigate('/', { replace: true })}>{t('moments.go_home')}</Button>}
          </>
        )}
      </Scr>
    </>
  )
}

type Draft = { text: string; asked?: Asked; lang: string }

function Story({ group, given }: { group: Group; given: string }) {
  const t = useT()
  const navigate = useNavigate()
  const goBack = useBack()
  const from = (useLocation().state as { from?: string } | null)?.from
  const { me } = useAuth()
  const languages = useLanguages()
  const plant = usePlants()?.find((one) => one.group_id === group.id)
  const { data: full } = useLoad<GroupWithMembers>(`/groups/${group.id}`)
  // Typed words wait here while the person is away.
  const [kept, keep] = useDraft<Draft>(`story_${group.id}_${given}`)
  const [asked, setAsked] = useState<Asked | undefined>(kept?.asked ?? (given ? { question: given, source: '', depth: 0, open: [] } : undefined))
  const [asking, setAsking] = useState<'no' | 'yes' | 'failed'>('no')
  const [depth, setDepth] = useState(kept?.asked?.depth ?? 0)
  const [how, setHow] = useState<'voice' | 'text'>(kept ? 'text' : 'voice')
  const [take, setTake] = useState<Take>()
  const [busy, setBusy] = useState(false)
  const [text, setText] = useState(kept?.text ?? '')
  const [lang, setLang] = useState(kept?.lang ?? me?.lang ?? getLang())
  const [who, setWho] = useState<Choice>()
  const [step, setStep] = useState<'tell' | 'who'>('tell')
  const [saving, setSaving] = useState<'no' | 'yes' | 'failed'>('no')
  const heading = useNewHeading(step)
  const skipped = useRef<string[]>(asked ? [asked.question] : [])
  const client = useRef(newId())
  const gone = useRef(false)
  const { leave, asking: sure } = useLeaving(busy || !!take, () => goBack('/memories'), step === 'who' ? () => setStep('tell') : undefined)
  useEffect(() => {
    gone.current = false
    return () => {
      gone.current = true
    }
  }, [])
  useEffect(() => keep(text.trim() ? { text, asked, lang } : null), [text, asked, lang]) // eslint-disable-line react-hooks/exhaustive-deps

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
    if (!given && !kept) void ask(0)
  }, [ask, given]) // eslint-disable-line react-hooks/exhaustive-deps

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
      keep(null)
      if (who.visibility === 'group') emit('contact', { group_id: group.id, kind: 'memory' })
      // Told from the conversation, and to everyone: back there, where it now shows.
      if (!gone.current) navigate(from && who.visibility === 'group' ? from : `/memories/${saved.id}`, { replace: true, state: { fresh: true } })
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
        <Hd title={t('memories.new')} small={t('memories.step', { n: 2 })} back={leave} />
        <Scr pad="4px 20px 24px">
          <Bars at={2} of={2} />
          <h1 ref={heading} tabIndex={-1} style={{ marginTop: 20 }}>{t('memories.who.title')}</h1>
          <p style={{ margin: '8px 0 20px' }}>{t('memories.who.text')}</p>
          <Who
            value={who}
            group={group.name}
            members={full?.members ?? []}
            onChange={(choice) => {
              setWho(choice)
              changed()
            }}
          />
          {saving === 'failed' && <p className="error" role="alert" style={{ marginTop: 16 }}>{t('memories.save_failed')}</p>}
        </Scr>
        <Foot>
          <Button data-testid="memories.save" disabled={!canSave || saving === 'yes'} onClick={() => void save()}>
            {t(saving === 'yes' ? 'memories.saving' : 'memories.save')}
          </Button>
        </Foot>
        {sure}
      </>
    )

  const still = asking === 'yes' || busy
  return (
    <>
      <Booth
        title={t('memories.new')}
        small={t('memories.step', { n: 1 })}
        bars={{ at: 1, of: 2 }}
        back={leave}
        plant={how === 'voice' ? plant : undefined}
        from={t('memories.for_group', { group: group.name })}
        listen={asked && <Listen text={asked.question} kind="asked" id={asked.id ?? ''} />}
        heading={heading}
        question={asking === 'failed' && !asked ? t('memories.ask_failed') : (asked?.question ?? t('memories.thinking'))}
        lang={asked ? 'en' : undefined}
        faint={asking === 'yes'}
        under={
          <>
            <Sample source={asked?.source}>{t('memories.sample_question')}</Sample>
            <div className="booth-do">
              <button type="button" className="mem-link" disabled={still} onClick={() => void ask(depth)}>
                <I.flip />
                {t(asking === 'failed' ? 'ui.share.retry' : 'memories.another')}
              </button>
              <label className="booth-pick">
                <span>{t('memories.depth')}</span>
                <select value={depth} disabled={still} onChange={(event) => void ask(Number(event.target.value))}>
                  {[0, 1, 2].map((n) => {
                    const locked = !!asked?.open.length && !asked.open[n]
                    return (
                      <option key={n} value={n} disabled={locked}>
                        {t(`memories.depth_${n}`)}
                        {locked && ` (${t('memories.is_locked')})`}
                      </option>
                    )
                  })}
                </select>
              </label>
            </div>
          </>
        }
        below={
          <div className="booth-do" style={{ margin: 0 }}>
            <button
              type="button"
              className="mem-link"
              disabled={busy}
              onClick={() => {
                setHow(how === 'voice' ? 'text' : 'voice')
                changed()
              }}
            >
              {how === 'voice' ? <I.pen /> : <I.mic />}
              {t(how === 'voice' ? 'memories.write_instead' : 'memories.speak_instead')}
            </button>
            <label className="booth-pick">
              <span>{t(how === 'voice' ? 'memories.lang_speak' : 'memories.lang_write')}</span>
              <select value={lang} disabled={busy} onChange={(event) => (setLang(event.target.value), changed())}>
                {(languages ?? [{ code: lang, native_name: lang, english_name: '' }]).map((one) => (
                  <option key={one.code} value={one.code}>{one.native_name}</option>
                ))}
              </select>
            </label>
          </div>
        }
      >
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
            dir="auto"
            lang={lang}
            maxLength={TEXT_MAX}
            aria-label={t('memories.your_story')}
            placeholder={t('memories.placeholder')}
            value={text}
            onChange={(event) => (setText(event.target.value), changed())}
          />
        )}
      </Booth>
      {ready && (
        <Foot>
          <Button data-testid="memories.next" onClick={() => setStep('who')}>{t('memories.next')}</Button>
        </Foot>
      )}
      {sure}
    </>
  )
}
