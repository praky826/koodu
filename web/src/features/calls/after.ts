/** After people talked: the plant hears it, and a quest that asked for a call is done. */
import { api } from '../../api'
import { mark } from '../../tulsi'

type Quest = { action: string; state: string }
/** Nobody waits longer than this for a slow line. */
const MOST_MS = 1500

/**
 * Told by the caller's own browser, because the server does not know who was in a call. Go to
 * the courtyard only when this is done: everything that grew is then on the server, and the
 * first plant that the page asks for is the new one. `first`: what must reach the server before.
 */
export async function heard(groupId: string, first?: Promise<unknown>) {
  mark(groupId, 'call')
  const tell = async () => {
    await first
    const quest = await api<Quest>('GET', `/groups/${groupId}/quest`)
    if (quest.action === 'call' && (quest.state === 'open' || quest.state === 'doing'))
      await api('POST', `/groups/${groupId}/quest/done`)
  }
  // Without an answer the quest can still be ticked by hand.
  await Promise.race([tell().catch(() => {}), new Promise((done) => setTimeout(done, MOST_MS))])
}
