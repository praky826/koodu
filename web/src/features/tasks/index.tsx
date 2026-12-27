/** /g/:id/quest: one quest at a time. Only your own doing of it is ever shown. */
import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { api, ApiError } from '../../api'
import type { RouteDef } from '../../features'
import { useT } from '../../i18n'
import { Button, toast } from '../../ui'
import { Foot, Hd, Listen, Scr } from '../../ui/screen'
import { questSteps, useQuests } from './quests'

function QuestPage() {
  const t = useT()
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const { data: quests, error } = useQuests(id)
  const [at, setAt] = useState<number>()
  const [busy, setBusy] = useState(false)

  const title = t('ui.quest.title')
  if (error) return <Hd title={t(error.messageKey)} back="/" />
  if (!quests?.length) return <Hd title={title} back={`/g/${id}`} />
  const index = at ?? Math.max(0, quests.findIndex((q) => !q.done))
  const quest = quests[index % quests.length]
  const name = t(`task.${quest.task_id}.title`)
  const steps = questSteps(t, quest.task_id)

  const done = () => {
    setBusy(true)
    api('POST', `/groups/${id}/tasks/${quest.slot}/done`).then(
      () => navigate(`/g/${id}`, { replace: true, state: { contact: 'task' } }),
      (problem: ApiError) => {
        setBusy(false)
        toast(t(problem.messageKey))
      },
    )
  }

  return (
    <div className="full" data-testid="tasks.item" data-done={quest.done}>
      <Hd title={title} back={`/g/${id}`} right={<Listen text={[`${name}.`, ...steps].join(' ')} />} />
      <Scr pad="6px 20px 180px">
        <h1>{name}</h1>
        <p style={{ margin: '8px 0 18px', fontSize: 19 }}>{t(`task.${quest.task_id}.hint`)}</p>
        <ol style={{ listStyle: 'none', padding: 0 }}>
          {steps.map((step, i) => (
            <li key={i} className="li" style={{ minHeight: 70 }}>
              <span className="av" style={{ width: 36, height: 36 }}>{i + 1}</span>
              <span className="g" style={{ fontSize: 19.5 }}>{step}</span>
            </li>
          ))}
        </ol>
        <p className="sm" style={{ marginTop: 14 }}>{t('ui.quest.only_you')}</p>
      </Scr>
      <Foot style={{ paddingBottom: 'max(22px, env(safe-area-inset-bottom))' }}>
        <Button data-testid="tasks.done" disabled={busy} onClick={done}>{t('ui.quest.did')}</Button>
        <Button variant="quiet" onClick={() => setAt((index + 1) % quests.length)}>{t('ui.quest.another')}</Button>
      </Foot>
    </div>
  )
}

export const routes: RouteDef[] = [{ path: '/g/:id/quest', Component: QuestPage }]
