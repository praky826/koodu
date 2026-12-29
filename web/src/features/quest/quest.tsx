/** Today's quest: its data, the card on the courtyard, and what its buttons open. */
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api, ApiError, type GroupWithMembers } from '../../api'
import { useT } from '../../i18n'
import { useLoad } from '../../live'
import { useGroupCall } from '../../screens/useGroupCall'
import { Button, toast } from '../../ui'
import { I } from '../../ui/icons'
import { Sample } from '../../ui/screen'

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

/** Opens the part of the app that an action needs. `sheet`: what asks before everybody rings. */
export function useGo(groupId: string) {
  const navigate = useNavigate()
  const { data: group } = useLoad<GroupWithMembers>(`/groups/${groupId}`)
  const { call, sheet } = useGroupCall(group)
  const go = (action: Action) => {
    if (action === 'moment' || action === 'game') navigate(`/moments/new?g=${groupId}`) // 'game': kept from older days
    if (action === 'memory') navigate(`/memories/new?g=${groupId}`)
    if (action === 'call') call()
  }
  return { go, sheet }
}

export function useQuest(groupId: string) {
  const t = useT()
  const { data, error, failed, reload } = useLoad<Quest>(`/groups/${groupId}/quest`, ['plant'])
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
  return { quest: data, error, failed, reload, move, busy }
}

export const Minutes = ({ n }: { n: number }) => {
  const t = useT()
  return <>{n === 1 ? t('quest.minute') : t('quest.minutes', { n })}</>
}

export type Today = ReturnType<typeof useQuest>

export function QuestCard({ groupId, today }: { groupId: string; today: Today }) {
  const t = useT()
  const navigate = useNavigate()
  const { quest, error, failed, reload, move, busy } = today
  const [more, setMore] = useState(false)
  if (!quest && (error || failed))
    return (
      <div className="cd rw">
        <p className="g">{t('quest.failed')}</p>
        <button type="button" className="chip" onClick={() => void reload()}>{t('quest.again')}</button>
      </div>
    )
  if (!quest) return <div className="skel" style={{ minHeight: 180 }} aria-busy="true" />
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
  // One line; the rest, "Tell the courtyard" too, is on the quest's own page.
  if (state === 'done')
    return (
      <button type="button" className="today-line" data-testid="quest.card" data-state={state} onClick={() => navigate(`/quest/${groupId}`)}>
        <I.chk />
        <span className="g"><b>{t('quest.title')}</b> · <span className="mu">{t('quest.done')}</span></span>
        <I.go />
      </button>
    )
  return (
    <div className="cd" data-testid="quest.card" data-state={state}>
      <div className="rw" style={{ flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
        <span className="g mu sm">
          {t('quest.title')} · <Minutes n={quest.minutes} />
        </span>
        <Sample source={quest.source}>{t('quest.sample')}</Sample>
      </div>
      <h2 className="quest-title" lang={quest.lang} dir="auto">{quest.title}</h2>
      {quest.group_did && <p className="sm" style={{ marginTop: 6 }}>{t('quest.group_did')}</p>}
      <Button variant="ghost" style={{ marginTop: 16 }} onClick={() => navigate(`/quest/${groupId}`)}>{t(state === 'doing' ? 'quest.see' : 'quest.start')}</Button>
      <div className="rw" style={{ justifyContent: 'center', gap: 4, flexWrap: 'wrap', marginTop: 8 }}>
        {quest.ideas.length > 0 && (
          <button type="button" className="quest-link" aria-expanded={more} data-testid="quest.more" onClick={() => setMore(!more)}>{t('quest.ideas')}</button>
        )}
        <button type="button" className="quest-link" disabled={busy} onClick={() => void move('skip')}>{t('quest.skip')}</button>
      </div>
      {more && <Ideas groupId={groupId} today={today} />}
    </div>
  )
}

const TOLD = 'koodu_told_quest'
/** Nobody hears who did a quest unless that person says so here. */
export function Tell({ groupId, quest }: { groupId: string; quest: string }) {
  const t = useT()
  const [told, setTold] = useState(() => localStorage.getItem(TOLD) === quest)
  if (told) return <p className="ct sm" role="status" style={{ padding: '12px 0' }}>{t('quest.told')}</p>
  const tell = () =>
    api('POST', `/groups/${groupId}/quest-told`).then(
      () => {
        localStorage.setItem(TOLD, quest)
        setTold(true)
      },
      (problem: ApiError) => toast(t(problem.messageKey)),
    )
  return <Button variant="ghost" data-testid="quest.tell" onClick={() => void tell()}>{t('quest.tell')}</Button>
}

/** Two smaller things, for when the quest is not for you. */
export function Ideas({ groupId, today: { quest } }: { groupId: string; today: Today }) {
  const t = useT()
  const { go, sheet } = useGo(groupId)
  if (!quest?.ideas.length) return null
  return (
    <>
      {quest.ideas.slice(0, 2).map((idea) => {
        const Icon = ICON[idea.action]
        return (
          <button key={idea.title} type="button" className="li" onClick={() => go(idea.action)}>
            <span className="tl"><Icon /></span>
            <span className="g">
              <b>{idea.title}</b>
              <span className="mu sm"><Minutes n={idea.minutes} /></span>
            </span>
            <span className="go"><I.go /></span>
          </button>
        )
      })}
      {sheet}
    </>
  )
}
