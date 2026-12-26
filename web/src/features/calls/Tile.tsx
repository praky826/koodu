/** The group screen's way in. The call itself is in Overlay, so it survives moving around. */
import { useState } from 'react'
import type { Group } from '../../api'
import { emit } from '../../bus'
import { useT } from '../../i18n'
import { useSync } from '../../live'
import { Button, Sheet } from '../../ui'

export function Tile({ group }: { group: Group }) {
  const t = useT()
  const live = useSync()?.calls.includes(group.id) ?? false
  const [open, setOpen] = useState(false)
  const call = () => {
    setOpen(false)
    emit('open_call', { group_id: group.id })
  }
  return (
    <>
      <button type="button" className="tile calls-tile" data-testid="calls.tile" onClick={() => setOpen(true)}>
        <span className="calls-mark" aria-hidden="true">📞</span>
        <span>{t('calls.title')}</span>
        {live && <span>{t('calls.open')}</span>}
      </button>
      {open && (
        <Sheet title={group.name} onClose={() => setOpen(false)}>
          <Button variant="cta" data-testid={live ? 'calls.join' : 'calls.start'} onClick={call}>
            {t(live ? 'calls.join' : 'calls.start')}
          </Button>
          <p className="hint">{t('calls.hint')}</p>
        </Sheet>
      )}
    </>
  )
}
