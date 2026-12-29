/** Today's question, one for the whole day: Home, the ring sheet and the ringing screen show the same. */
import { useSync } from '../../live'

const ALL = [0, 1, 2, 3, 4, 5, 6]
/** These three fit a cousin and a friend as well as a grandparent. */
const ANYBODY = [0, 5, 6]
const DAY_MS = 24 * 60 * 60 * 1000

/** The key of the question to show. `elder`: it is for a grandparent. */
export function useQuestion(elder = false) {
  const now = useSync()?.world.now
  const today = Math.floor(new Date(now ?? Date.now()).getTime() / DAY_MS)
  const from = elder ? ALL : ANYBODY
  return `calls.ask_${from[today % from.length]}`
}
