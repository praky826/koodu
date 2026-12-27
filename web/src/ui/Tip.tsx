/** One line that explains a place the first time. Put away for good, or brought back in Help. */
import { useState } from 'react'
import { useT } from '../i18n'
import { I } from './icons'

const PREFIX = 'koodu_tip_'
export const resetTips = () =>
  Object.keys(localStorage).filter((key) => key.startsWith(PREFIX)).forEach((key) => localStorage.removeItem(key))

export function Tip({ id }: { id: 'courtyard' | 'moments' | 'memories' | 'wraps' | 'games' }) {
  const t = useT()
  const [open, setOpen] = useState(() => localStorage.getItem(PREFIX + id) === null)
  if (!open) return null
  const away = () => {
    localStorage.setItem(PREFIX + id, '1')
    setOpen(false)
  }
  return (
    <div className="tip" data-testid={`tip.${id}`}>
      <p>{t(`courtyard.tip_${id}`)}</p>
      <button type="button" aria-label={t('courtyard.tip_away')} onClick={away}><I.x /></button>
    </div>
  )
}
