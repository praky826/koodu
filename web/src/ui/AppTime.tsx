/** Passes the app's own time on, so that "today" follows the demo clock. Draws nothing. */
import { useSync } from '../live'
import { setAppNow } from '../tulsi'

export function AppTime() {
  setAppNow(useSync()?.world.now)
  return null
}
