/**
 * After ringing someone: did you talk? The plant grows on their word. Nothing checks it, as
 * that would mean watching people's phones, but it is asked only once a call was tried;
 * before that it is a quiet line for those who met or rang another way.
 */
import { useT } from '../../i18n'
import { Button } from '../../ui'
import { I } from '../../ui/icons'

type Props = { rang: boolean; name: string; busy: boolean; onYes: () => void; onNo: () => void }

export function Talked({ rang, name, busy, onYes, onNo }: Props) {
  const t = useT()
  if (!rang)
    return (
      <p className="ct">
        <button type="button" className="quest-link" disabled={busy} data-testid="calls.talked" onClick={onYes}>{t('calls.talked_already')}</button>
      </p>
    )
  return (
    <section className="st" data-testid="calls.after">
      <h3>{t('calls.did_talk', { name })}</h3>
      <Button disabled={busy} data-testid="calls.talked" onClick={onYes}><I.heart />{t('calls.talked')}</Button>
      <Button variant="ghost" data-testid="calls.no_answer" onClick={onNo}>{t('calls.no_answer')}</Button>
      <p className="sm ct">{t('calls.talked_text')}</p>
    </section>
  )
}
