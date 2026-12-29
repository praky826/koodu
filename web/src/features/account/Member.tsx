/** On People: leaving, at the end of the page; blocking, reporting or removing, in a person's sheet. */
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api, ApiError, type GroupWithMembers, type Person } from '../../api'
import { useMe } from '../../auth'
import { useT } from '../../i18n'
import { Button, Sheet, toast } from '../../ui'
import { I } from '../../ui/icons'
import { Li } from '../../ui/screen'
import { ReportForm } from './Report'

type Step = 'leave' | 'block' | 'remove' | 'report'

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

  const verb = step && step !== 'report' ? t(`account.${step}`) : ''
  const sheet = step && (
    step === 'report' ? (
      <Sheet title={t('account.report')} onClose={close}>
        <ReportForm kind="person" id={person.id} onSent={() => { close(); toast(t('account.sent')) }} />
      </Sheet>
    ) : (
      // The button says again what it does, never only "yes".
      <Sheet title={verb} onClose={close}
        foot={<Button variant="danger" data-testid="account.confirm" disabled={busy} onClick={confirm}>{verb}</Button>}>
        <p className="lead">
          {step === 'leave' ? t('account.leave_ask', { group: group.name }) : t(`account.${step}_ask`, { name: person.name })}
        </p>
      </Sheet>
    )
  )

  if (self)
    return (
      <>
        <Button variant="quiet" className="leave" data-testid="account.leave" onClick={() => setStep('leave')}>{t('account.leave')}</Button>
        {sheet}
      </>
    )

  return (
    <div className="list on-sheet">
      <Li icon={<I.shield />} title={t('account.block')} testid="account.block" onClick={() => setStep('block')} />
      <Li icon={<I.info />} title={t('account.report')} testid="account.report" onClick={() => setStep('report')} />
      {group.is_creator && <Li icon={<I.x />} title={t('account.remove')} testid="account.remove" onClick={() => setStep('remove')} />}
      {sheet}
    </div>
  )
}
