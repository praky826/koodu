/** /g/:id/plant: how the plant grows, and what can be done today. */
import type { ReactNode } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import type { GroupWithMembers } from '../../api'
import { useMe } from '../../auth'
import { useT } from '../../i18n'
import { useLoad, useSync } from '../../live'
import { marked } from '../../tulsi'
import { Button } from '../../ui'
import { I } from '../../ui/icons'
import { Foot, Hd, Scr } from '../../ui/screen'
import { elderTime, nextQuest, useQuests, type Elder } from '../tasks/quests'
import { usePlants } from './store'

export function PlantPage() {
  const t = useT()
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const me = useMe()
  const now = useSync()?.world.now
  const { data: group, error } = useLoad<GroupWithMembers>(`/groups/${id}`)
  const { data: elder } = useLoad<Elder>(`/groups/${id}/elder`, ['elder'])
  const quest = nextQuest(useQuests(id).data)
  const plant = usePlants()?.find((p) => p.group_id === id)

  if (error) return <Hd title={t(error.messageKey)} back="/" />
  const back = <Hd title={t('ui.state.how')} back={`/g/${id}`} />
  if (!group || !plant) return back
  const name = group.name

  const card = (icon: ReactNode, title: string, text: string, done: boolean) => (
    <div className={`how ${done ? 'done' : ''}`}>
      <span>{done ? <I.chk /> : icon}</span>
      <div>
        <b>{title}</b>
        <p className="sm">{done ? t('ui.plant.done') : text}</p>
      </div>
    </div>
  )

  return (
    <>
      {back}
      <Scr pad="0 20px 130px">
        <div data-testid="plant.view">
          <h1 style={{ marginTop: 6 }}>
            {me.name ? t('ui.plant.title_name', { name: me.name }) : t('ui.plant.title')}
          </h1>
          <p style={{ marginTop: 8 }}>{t('ui.plant.intro', { group: name })}</p>
          {card(<I.vid />, t('ui.plant.call', { group: name }), t('ui.plant.call_text'), marked(id, 'call', now))}
          {card(<I.cam />, t('ui.plant.instant'), t('ui.plant.instant_text'), plant.mine.photo)}
          {card(<I.cam />, t('ui.plant.snap'), t('ui.plant.snap_text', { group: name }), plant.mine.photo)}
          {card(<I.chk />, t('ui.plant.quest'), quest ? `${t(`task.${quest.task_id}.title`)}.` : '', plant.mine.task)}
          {elder && elder.status !== 'none' &&
            card(
              <I.call />,
              t('ui.plant.ajji', { name: elder.name }),
              t('ui.plant.ajji_text', { time: elderTime(t, elder.hour) }),
              marked(id, 'elder', now),
            )}
          <p className="ct" style={{ marginTop: 18 }}>{t('ui.plant.nobody')}</p>
        </div>
      </Scr>
      <Foot>
        <Button onClick={() => navigate(`/camera?group=${id}`, { state: { from: `/g/${id}/plant` } })}>
          {t('ui.plant.button')}
        </Button>
      </Foot>
    </>
  )
}
