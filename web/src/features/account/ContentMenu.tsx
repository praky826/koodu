/** Report, under an open photo, a reply and a story. */
import { useState, type SyntheticEvent } from 'react'
import { useT } from '../../i18n'
import { Sheet } from '../../ui'
import { ReportForm } from './Report'

/** This sits inside other dialogs: closing its sheet must not close theirs. React passes a
 *  dialog's `close` up to every parent, though a div's type does not list it. */
const stop = (event: SyntheticEvent) => event.stopPropagation()
const keepInside = { onClose: stop, onCancel: stop, onClick: stop }

export function ContentMenu({ kind, id }: { kind: 'photo' | 'reply' | 'story'; id: string }) {
  const t = useT()
  const [open, setOpen] = useState(false)
  const [sent, setSent] = useState(false)
  return (
    <div {...keepInside}>
      <button type="button" className="account-quiet" data-testid="account.report" onClick={() => setOpen(true)}>
        <span aria-hidden="true">⚑ </span>
        {t('account.report')}
      </button>
      {sent && <p role="status">{t('account.sent')}</p>}
      {open && (
        <Sheet title={t('account.report')} onClose={() => setOpen(false)}>
          <ReportForm kind={kind} id={id} onSent={() => { setOpen(false); setSent(true) }} />
        </Sheet>
      )}
    </div>
  )
}
