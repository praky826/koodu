/** Photos of the people near you, and what you call them, asked for once for every screen. */
import { createContext, useContext, type ReactNode } from 'react'
import { useLoad } from '../live'

type Near = Record<string, { photo: string | null; called: string | null; family: string[] }>
const People = createContext<{ near: Near; reload: () => unknown }>({ near: {}, reload: () => {} })

export function PeopleProvider({ children }: { children: ReactNode }) {
  const { data, reload } = useLoad<Near>('/people', ['plant'])
  return <People value={{ near: data ?? {}, reload }}>{children}</People>
}
export const usePhoto = (id?: string) => {
  const { near } = useContext(People)
  return id ? near[id]?.photo : undefined
}
/** Your own word for someone, or their name. In a courtyard that is not a family, their name. */
export const useCalled = (group?: string) => {
  const { near } = useContext(People)
  return (person: { id: string; name: string }, here = group) => {
    const one = near[person.id]
    return (one?.called && (!here || one.family.includes(here)) && one.called) || person.name
  }
}
export const useReloadPeople = () => useContext(People).reload
