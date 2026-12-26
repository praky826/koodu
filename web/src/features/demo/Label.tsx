/** "Sample data", on every screen of a sandbox, above open dialogs too (R26). */
import { useEffect, useRef } from 'react'
import { useT } from '../../i18n'

export function Label() {
  const t = useT()
  const ref = useRef<HTMLParagraphElement>(null)

  useEffect(() => {
    const label = ref.current!
    document.documentElement.dataset.demo = ''
    // A popover shares the top layer with dialogs; showing it again puts it in front.
    const raise = () => {
      if (!label.showPopover) return
      if (label.matches(':popover-open')) label.hidePopover()
      label.showPopover()
    }
    raise()
    const watch = new MutationObserver(raise)
    watch.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['open'] })
    return () => {
      watch.disconnect()
      delete document.documentElement.dataset.demo
    }
  }, [])

  return (
    <p ref={ref} popover="manual" className="demo-label" data-testid="demo.label">
      {t('demo.label')}
    </p>
  )
}
