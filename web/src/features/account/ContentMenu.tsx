/** Report, under an open photo, a reply and a story. */
import { useState } from 'react'
import { useT } from '../../i18n'
import { Sheet } from '../../ui'
import { ReportForm } from './Report'

export function ContentMenu({ kind, id }: { kind: 'photo' | 'reply' | 'story'; id: string }) {
  const t = useT()
  const [open, setOpen] = useState(false)
  const [sent, setSent] = useState(false)
  return (
    <div className="account-report" onClick={(event) => event.stopPropagation()}>
      <button type="button" className="account-quiet" data-testid="account.report" onClick={() => setOpen(true)}>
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
