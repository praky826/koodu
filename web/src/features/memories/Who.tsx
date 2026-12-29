/** Who can see a memory. Three plain choices, each saying what it means. */
import type { Person } from '../../api'
import { useAuth } from '../../auth'
import { useT } from '../../i18n'
import { I } from '../../ui/icons'
import { useCalled } from '../../ui/people'
import { Av, Op } from '../../ui/screen'
import type { Memory, Visibility } from './memory'

const ICON = { private: <I.lock key="i" />, group: <I.users key="i" />, selected: <I.shield key="i" /> }
export type Choice = { visibility: Visibility; to: string[] }

export function Who({ value, onChange, group, members }: { value?: Choice; onChange: (choice: Choice) => void; group: string; members: Person[] }) {
  const t = useT()
  const { me } = useAuth()
  const called = useCalled()
  const others = members.filter((person) => person.id !== me?.id)
  const to = value?.to ?? []
  const choose = (visibility: Visibility) => () => onChange({ visibility, to })
  const line = (visibility: Visibility, title: string, text: string) => (
    <Op on={value?.visibility === visibility} onClick={choose(visibility)} testid={`memories.who.${visibility}`} right={ICON[visibility]}>
      <b className="mem-who">{title}</b>
      <span className="mu sm">{text}</span>
    </Op>
  )
  return (
    <div className="st">
      {line('group', t('memories.who.group', { group }), t('memories.who.group_text'))}
      {others.length > 0 && line('selected', t('memories.who.selected'), t('memories.who.selected_text'))}
      {value?.visibility === 'selected' && (
        <div className="list on-sheet" role="group" aria-label={t('memories.who.selected')}>
          {others.map((person) => (
            <label key={person.id} className="li tick">
              <input
                type="checkbox"
                checked={to.includes(person.id)}
                onChange={() =>
                  onChange({ visibility: 'selected', to: to.includes(person.id) ? to.filter((id) => id !== person.id) : [...to, person.id] })
                }
              />
              <Av id={person.id} name={called(person)} size={40} />
              <span className="g">{called(person)}</span>
            </label>
          ))}
        </div>
      )}
      {line('private', t('memories.who.private'), t('memories.who.private_text'))}
    </div>
  )
}

/** The privacy of one memory, in a few words. */
export function usePrivacy(memory: Memory, group?: string) {
  const t = useT()
  if (memory.visibility === 'private') return t('memories.chip.private')
  if (memory.visibility === 'group') return group ?? t('memories.chip.group')
  if (!memory.to) return t('memories.chip.chosen')
  return memory.to.length === 1 ? t('memories.chip.one', { name: memory.to[0].name }) : t('memories.chip.people', { n: memory.to.length })
}
export const Privacy = ({ memory, group }: { memory: Memory; group?: string }) => (
  <span className="chip">{ICON[memory.visibility]}{usePrivacy(memory, group)}</span>
)
