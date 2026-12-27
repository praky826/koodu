/** Memories: voice notes, telling your story, and a wrap for every group. */
import type { RouteDef } from '../../features'
import { Memories } from './Memories'
import { Note } from './Note'
import { Tell } from './Tell'

export const routes: RouteDef[] = [
  { path: '/memories', Component: Memories },
  { path: '/memories/note/:id', Component: Note },
  { path: '/memories/tell', Component: Tell },
]
