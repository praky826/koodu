/** The call, from the caller's ringing to the live screen. */
import { Live } from './Live'
import { Night } from './Ringing'
import type { Joined } from './types'
import { reopen, useModal } from './useModal'

type Props = { call: Joined; onCancel: () => void; onLeave: () => void; onFail: () => void }

export function CallScreen({ call, ...on }: Props) {
  const ref = useModal()
  return (
    <dialog
      ref={ref}
      className="layer call-screen"
      aria-label={call.name}
      data-testid="calls.screen"
      onCancel={(event) => event.preventDefault()}
      onClose={reopen(ref)}
    >
      <Night />
      <Live call={call} {...on} />
    </dialog>
  )
}
