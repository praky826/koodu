/** Today's quests, and the few server shapes the plant's screens read. */
import { useLoad } from '../../live'

export type Quest = { slot: number; task_id: string; icon: string; done: boolean }
export const useQuests = (groupId: string) => useLoad<Quest[]>(`/groups/${groupId}/tasks`, ['plant'])
/** The one to show: the first not done, or the first. */
export const nextQuest = (quests: Quest[] | undefined) => quests?.find((q) => !q.done) ?? quests?.[0]
export const questSteps = (t: (key: string) => string, taskId: string) =>
  [1, 2, 3].map((n) => t(`step.${taskId}.${n}`)).filter(Boolean)

export type Elder = { name: string; lang: string; status: 'none' | 'asking' | 'on' | 'off'; hour: number }
export const elderTime = (t: (key: string) => string, hour: number) =>
  t(hour === 10 ? 'ui.ajji.ten_am' : hour === 18 ? 'ui.ajji.six_pm' : 'ui.ajji.seven_pm')

export type VoiceList = {
  received: { id: string; from: { id: string; name: string }; title: string; len: number; is_new: boolean; at: string }[]
}
