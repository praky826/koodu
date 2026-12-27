/** Family memories, and the older private voice notes. */
import type { RouteDef } from '../../features'
import { Memories } from './Memories'
import { New } from './New'
import { Note } from './Note'
import { One } from './One'
import { Tell } from './Tell'

export const routes: RouteDef[] = [
  { path: '/memories', Component: Memories },
  { path: '/memories/new', Component: New },
  { path: '/memories/:id', Component: One },
  { path: '/memories/note/:id', Component: Note },
  { path: '/memories/tell', Component: Tell },
]
