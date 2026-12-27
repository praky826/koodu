/** Today's three tasks. Only your own "Done" is ever shown. */
import { useState } from 'react'
import { api, ApiError, type Group } from '../../api'
import type { SlotDef } from '../../features'
import { useT } from '../../i18n'
import { useLoad } from '../../live'
import { Sheet, toast } from '../../ui'
import './tasks.css'

type Task = { slot: number; task_id: string; icon: string; done: boolean }

function Tile({ group }: { group: Group }) {
  const t = useT()
  const [open, setOpen] = useState(false)
  const { data: tasks, reload } = useLoad<Task[]>(`/groups/${group.id}/tasks`)

  const finish = (slot: number) =>
    api('POST', `/groups/${group.id}/tasks/${slot}/done`).then(reload, (problem: ApiError) =>
      toast(t(problem.messageKey)),
    )

  return (
    <>
      <button type="button" className="menu-item" data-testid="tasks.tile" onClick={() => setOpen(true)}>
        <span className="menu-mark tasks-mark" aria-hidden="true">✓</span>
        <span>{t('tasks.title')}</span>
        {tasks && <span>{t('tasks.left', { n: tasks.filter((task) => !task.done).length })}</span>}
      </button>
      {open && (
        <Sheet title={t('tasks.today')} onClose={() => setOpen(false)}>
          <ul className="list">
            {tasks?.map((task) => (
              <li key={task.slot} className="card tasks-item" data-testid="tasks.item" data-done={task.done}>
                <span className="tasks-icon" aria-hidden="true">{task.icon}</span>
                <span className="tasks-text">
                  <b>{t(`task.${task.task_id}.title`)}</b>
                  <span>{t(`task.${task.task_id}.hint`)}</span>
                </span>
                <button type="button" className="tasks-done" data-testid="tasks.done" disabled={task.done}
                  onClick={() => finish(task.slot)}>
                  {t('tasks.done')}
                  {task.done && <span aria-hidden="true"> ✓</span>}
                </button>
              </li>
            ))}
          </ul>
        </Sheet>
      )}
    </>
  )
}

export const slots: Record<string, SlotDef> = { group_menu: { order: 40, Component: Tile } }
