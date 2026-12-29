import { api } from '../../api'
import type { Memory } from '../memories/memory'

/** The newest story of theirs that this person may read: something to ask about. */
export const lately = (id: string) =>
  api<Memory[]>('GET', '/memories').then((all) => all.find((one) => one.author.id === id && one.title)?.title, () => undefined)
