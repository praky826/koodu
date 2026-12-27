/** "What is wrong?", and it is sent to the team. The person reported is not told. */
import { useState, type FormEvent } from 'react'
import { api, ApiError } from '../../api'
import { useT } from '../../i18n'
import { Button, toast } from '../../ui'

type Kind = 'photo' | 'reply' | 'story' | 'person'

export function ReportForm({ kind, id, onSent }: { kind: Kind; id: string; onSent: () => void }) {
  const t = useT()
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')

  const send = (event: FormEvent) => {
    event.preventDefault()
    event.stopPropagation()
    api('POST', '/reports', { kind, id, reason }).then(onSent, (problem: ApiError) => {
      setError(problem.messageKey)
      toast(t(problem.messageKey))
    })
  }

  return (
    <form className="st" onSubmit={send}>
      <label className="account-field">
        {t('account.reason')}
        <textarea
          rows={3}
          maxLength={500}
          required
          value={reason}
          data-testid="account.reason"
          onChange={(event) => setReason(event.target.value)}
        />
      </label>
      {error && <p role="alert" className="account-error">{t(error)}</p>}
      <Button type="submit" data-testid="account.send-report">
        {t('account.send')}
      </Button>
    </form>
  )
}
