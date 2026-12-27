/** Who can see a memory. Three plain choices, each saying what it means. */
import type { Person } from '../../api'
import { useAuth } from '../../auth'
import { useT } from '../../i18n'
import { I } from '../../ui/icons'
import { Av, Op } from '../../ui/screen'
import type { Memory, Visibility } from './memory'

export type Choice = { visibility: Visibility; to: string[] }

export function Who({ value, onChange, group, members }: { value?: Choice; onChange: (choice: Choice) => void; group: string; members: Person[] }) {
  const t = useT()
  const { me } = useAuth()
  const others = members.filter((person) => person.id !== me?.id)
  const to = value?.to ?? []
  const choose = (visibility: Visibility) => () => onChange({ visibility, to })
  const line = (visibility: Visibility, title: string, text: string) => (
    <Op on={value?.visibility === visibility} onClick={choose(visibility)} testid={`memories.who.${visibility}`}>
      <b style={{ display: 'block', fontSize: 19.5 }}>{title}</b>
      <span className="mu sm">{text}</span>
    </Op>
  )
  return (
    <div className="st">
      {line('group', t('memories.who.group', { group }), t('memories.who.group_text'))}
      {others.length > 0 && line('selected', t('memories.who.selected'), t('memories.who.selected_text'))}
      {value?.visibility === 'selected' && (
        <div className="cd" role="group" aria-label={t('memories.who.selected')}>
          {others.map((person) => (
            <label key={person.id} className="tick">
              <input
                type="checkbox"
                checked={to.includes(person.id)}
                onChange={() =>
                  onChange({ visibility: 'selected', to: to.includes(person.id) ? to.filter((id) => id !== person.id) : [...to, person.id] })
                }
              />
              <Av name={person.name} size={38} />
              {person.name}
            </label>
          ))}
        </div>
      )}
      {line('private', t('memories.who.private'), t('memories.who.private_text'))}
    </div>
  )
}

/** The privacy of one memory, in a few words. */
export function Privacy({ memory, group }: { memory: Memory; group?: string }) {
  const t = useT()
  const [icon, text] =
    memory.visibility === 'private'
      ? [<I.lock key="i" />, t('memories.chip.private')]
      : memory.visibility === 'group'
        ? [<I.users key="i" />, group ?? t('memories.chip.group')]
        : [
            <I.shield key="i" />,
            !memory.to
              ? t('memories.chip.chosen')
              : memory.to.length === 1
                ? t('memories.chip.one', { name: memory.to[0].name })
                : t('memories.chip.people', { n: memory.to.length }),
          ]
  return (
    <span className="chip">
      {icon}
      {text}
    </span>
  )
}
