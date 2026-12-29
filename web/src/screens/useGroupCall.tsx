/** "Call the group": a call that is open is joined at once, alone it leads to inviting, and
 *  otherwise a sheet opens, whose button rings. */
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import type { GroupWithMembers } from '../api'
import { useMe } from '../auth'
import { emit } from '../bus'
import { RingGroup } from '../features/calls/RingGroup'
import { useSync } from '../live'

export function useGroupCall(group?: GroupWithMembers) {
  const me = useMe()
  const navigate = useNavigate()
  const calls = useSync()?.calls
  const [open, setOpen] = useState(false)
  const calling = !!group && (calls?.includes(group.id) ?? false)
  const alone = !!group && !group.members.some((p) => p.id !== me.id)
  const call = () => {
    if (!group) return
    if (calling) emit('open_call', { group_id: group.id })
    else if (alone) navigate(`/g/${group.id}/invite`)
    else setOpen(true)
  }
  const sheet = open && group && <RingGroup id={group.id} name={group.name} members={group.members} onClose={() => setOpen(false)} />
  return { call, calling, alone, sheet }
}
