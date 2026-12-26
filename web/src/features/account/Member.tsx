/** On a row of the member list: leave on your own, block, report or remove on another's. */
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api, ApiError, type GroupWithMembers, type Person } from '../../api'
import { useMe } from '../../auth'
import { useT } from '../../i18n'
import { Button, Sheet, toast } from '../../ui'
import { ReportForm } from './Report'

type Step = 'menu' | 'leave' | 'block' | 'remove' | 'report'

export function Member({ group, person }: { group: GroupWithMembers; person: Person }) {
  const t = useT()
  const me = useMe()
  const navigate = useNavigate()
  const [step, setStep] = useState<Step | null>(null)
  const [busy, setBusy] = useState(false)
  const self = person.id === me.id
  const close = () => setStep(null)

  const act = (path: string, body: object | undefined, then: () => void) => {
    setBusy(true)
    api('POST', path, body)
      .then(
        () => {
          close()
          then()
        },
        (problem: ApiError) => toast(t(problem.messageKey)),
      )
      .finally(() => setBusy(false))
  }
  const confirm = () => {
    if (step === 'leave') act(`/groups/${group.id}/leave`, undefined, () => navigate('/', { replace: true }))
    // The list asks again when the server hints.
    if (step === 'block') act('/blocks', { user_id: person.id }, () => {})
    if (step === 'remove') act(`/groups/${group.id}/remove`, { user_id: person.id }, () => {})
  }

  const question = {
    leave: t('account.leave_ask', { group: group.name }),
    block: t('account.block_ask'),
    remove: t('account.remove_ask', { name: person.name }),
  }

  return (
    <>
      {self ? (
        <button type="button" className="account-quiet" data-testid="account.leave" onClick={() => setStep('leave')}>
          {t('account.leave')}
        </button>
      ) : (
        <button
          type="button"
          className="round"
          data-testid="account.person"
          aria-label={t('account.options', { name: person.name })}
          onClick={() => setStep('menu')}
        >
          <span aria-hidden="true">⋯</span>
        </button>
      )}
      {step && (
        <Sheet title={self ? t('account.leave') : person.name} onClose={close}>
          {step === 'menu' && (
            <>
              <Button variant="ghost" data-testid="account.block" onClick={() => setStep('block')}>
                {t('account.block')}
              </Button>
              <Button variant="ghost" data-testid="account.report" onClick={() => setStep('report')}>
                {t('account.report')}
              </Button>
              {group.is_creator && (
                <Button variant="ghost" data-testid="account.remove" onClick={() => setStep('remove')}>
                  {t('account.remove')}
                </Button>
              )}
            </>
          )}
          {step === 'report' && (
            <ReportForm kind="person" id={person.id} onSent={() => { close(); toast(t('account.sent')) }} />
          )}
          {(step === 'leave' || step === 'block' || step === 'remove') && (
            <>
              <p>{question[step]}</p>
              <Button variant="cta" data-testid="account.confirm" disabled={busy} onClick={confirm}>
                {t('account.yes')}
              </Button>
            </>
          )}
        </Sheet>
      )}
    </>
  )
}
