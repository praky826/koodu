/** Today's quest: its data, the card on the courtyard, and what its buttons open. */
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api, ApiError } from '../../api'
import { emit } from '../../bus'
import { useT } from '../../i18n'
import { useLoad } from '../../live'
import { Button, toast } from '../../ui'
import { I } from '../../ui/icons'
import { Sample } from '../../ui/screen'
import { Words } from '../../ui/Words'

export type Action = 'moment' | 'memory' | 'call' | 'game' | 'done'
export type Quest = {
  id: string
  title: string
  body: string
  why: string
  steps: string[]
  minutes: number
  action: Action
  lang: string
  source: string
  state: 'open' | 'doing' | 'done' | 'skipped'
  group_did: boolean
  ideas: { title: string; minutes: number; action: Action }[]
}
export const ICON = { moment: I.cam, memory: I.mic, call: I.vid, game: I.pic, done: I.heart }

/** Opens the part of the app that an action needs. */
export function useGo(groupId: string) {
  const navigate = useNavigate()
  return (action: Action) => {
    if (action === 'moment') navigate(`/moments/new?g=${groupId}`)
    if (action === 'memory') navigate(`/memories/new?g=${groupId}`)
    if (action === 'game') navigate(`/play?g=${groupId}`)
    if (action === 'call') emit('open_call', { group_id: groupId })
  }
}

export function useQuest(groupId: string) {
  const t = useT()
  const { data, error, reload } = useLoad<Quest>(`/groups/${groupId}/quest`, ['plant'])
  const [busy, setBusy] = useState(false)
  const move = async (step: 'start' | 'done' | 'skip' | 'undo-skip') => {
    setBusy(true)
    try {
      await api('POST', `/groups/${groupId}/quest/${step}`)
      await reload()
      return true
    } catch (problem) {
      toast(t((problem as ApiError).messageKey))
      return false
    } finally {
      setBusy(false)
    }
  }
  return { quest: data, error, reload, move, busy }
}

export const Minutes = ({ n }: { n: number }) => {
  const t = useT()
  return <>{n === 1 ? t('quest.minute') : t('quest.minutes', { n })}</>
}

export type Today = ReturnType<typeof useQuest>

export function QuestCard({ groupId, today }: { groupId: string; today: Today }) {
  const t = useT()
  const navigate = useNavigate()
  const { quest, error, reload, move, busy } = today
  const [more, setMore] = useState(false)
  if (error)
    return (
      <div className="cd rw">
        <p className="g">{t('quest.failed')}</p>
        <button type="button" className="chip" onClick={() => void reload()}>{t('quest.again')}</button>
      </div>
    )
  if (!quest) return <div className="skel" style={{ minHeight: 230 }} aria-busy="true" />
  const { state } = quest
  if (state === 'skipped')
    return (
      <div className="cd rw" data-testid="quest.card" data-state={state}>
        <p className="g">{t('quest.skipped')}</p>
        <button type="button" className="chip" disabled={busy} onClick={() => void move('undo-skip')}>
          {t('quest.undo')}
        </button>
      </div>
    )
  return (
    <div className="cd" data-testid="quest.card" data-state={state} style={{ padding: 20 }}>
      <div className="rw" style={{ flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
        <span className="g mu sm" style={{ fontWeight: 500 }}>
          {t('quest.title')} · <Minutes n={quest.minutes} />
        </span>
        <Sample source={quest.source}>{t('quest.sample')}</Sample>
      </div>
      <h2 className="quest-title" lang={quest.lang} dir="auto">{quest.title}</h2>
      {state === 'done' ? (
        <>
          <p className="rw" style={{ marginTop: 12, color: 'var(--sprout)', gap: 10 }}>
            <I.chk />
            <span className="g">{t('quest.done')}</span>
          </p>
          <Tell groupId={groupId} quest={quest.id} />
        </>
      ) : (
        <>
          <Words kind="quest" id={quest.id} text={quest.body} lang={quest.lang} listen={false} style={{ color: 'var(--mute)', marginTop: 6 }} />
          {quest.group_did && <p className="sm" style={{ marginTop: 6 }}>{t('quest.group_did')}</p>}
          <Button style={{ marginTop: 14 }} onClick={() => navigate(`/quest/${groupId}`)}>{t(state === 'doing' ? 'quest.see' : 'quest.start')}</Button>
          <div className="rw" style={{ justifyContent: 'center', gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
            {quest.ideas.length > 0 && (
              <button type="button" className="quest-link" aria-expanded={more} data-testid="quest.more" onClick={() => setMore(!more)}>{t('quest.ideas')}</button>
            )}
            <button type="button" className="quest-link" disabled={busy} onClick={() => void move('skip')}>{t('quest.skip')}</button>
          </div>
          {more && <Ideas groupId={groupId} today={today} />}
        </>
      )}
    </div>
  )
}

const TOLD = 'koodu_told_quest'
/** Nobody hears who did a quest unless that person says so here. */
export function Tell({ groupId, quest }: { groupId: string; quest: string }) {
  const t = useT()
  const [told, setTold] = useState(() => localStorage.getItem(TOLD) === quest)
  if (told) return <p className="sm" style={{ marginTop: 6 }}>{t('quest.told')}</p>
  const tell = () =>
    api('POST', `/groups/${groupId}/quest-told`).then(
      () => {
        localStorage.setItem(TOLD, quest)
        setTold(true)
      },
      (problem: ApiError) => toast(t(problem.messageKey)),
    )
  return <button type="button" className="quest-link" style={{ padding: 0 }} data-testid="quest.tell" onClick={() => void tell()}>{t('quest.tell')}</button>
}

/** Two smaller things, for when the quest is not for you. */
export function Ideas({ groupId, today: { quest } }: { groupId: string; today: Today }) {
  const t = useT()
  const go = useGo(groupId)
  if (!quest?.ideas.length) return null
  return (
    <>
      <div>
        {quest.ideas.slice(0, 2).map((idea) => {
          const Icon = ICON[idea.action]
          return (
            <button key={idea.title} type="button" className="li" style={{ minHeight: 68 }} onClick={() => go(idea.action)}>
              <span className="tl"><Icon /></span>
              <span className="g">
                <b style={{ display: 'block', lineHeight: 1.25 }}>{idea.title}</b>
                <span className="mu sm"><Minutes n={idea.minutes} /></span>
              </span>
              <I.go />
            </button>
          )
        })}
      </div>
    </>
  )
}
