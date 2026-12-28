/** After people talked: the plant hears it, and a quest that asked for a call is done. */
import { api } from '../../api'
import { mark } from '../../tulsi'

type Quest = { action: string; state: string }

/** Told by the caller's own browser, because the server does not know who was in a call. */
export async function heard(groupId: string) {
  mark(groupId, 'call')
  try {
    const quest = await api<Quest>('GET', `/groups/${groupId}/quest`)
    if (quest.action === 'call' && (quest.state === 'open' || quest.state === 'doing'))
      await api('POST', `/groups/${groupId}/quest/done`)
  } catch {
    // The quest can still be ticked by hand.
  }
}
