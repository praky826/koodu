/** Photos of the people near you, and what you call them, asked for once for every screen. */
import { createContext, useContext, type ReactNode } from 'react'
import { useLoad } from '../live'

export type Near = Record<string, { name: string; photo: string | null; called: string | null; groups: string[] }>
const People = createContext<{ near: Near; reload: () => unknown }>({ near: {}, reload: () => {} })

export function PeopleProvider({ children }: { children: ReactNode }) {
  const { data, reload } = useLoad<Near>('/people', ['plant'])
  return <People value={{ near: data ?? {}, reload }}>{children}</People>
}
/** Everyone in this person's courtyards, themself too, by id. */
export const useNear = () => useContext(People).near
export const usePhoto = (id?: string) => {
  const { near } = useContext(People)
  return id ? near[id]?.photo : undefined
}
/** Your own word for someone, or their name. */
export const useCalled = () => {
  const { near } = useContext(People)
  return (person: { id: string; name: string }) => near[person.id]?.called || person.name
}
export const useReloadPeople = () => useContext(People).reload
