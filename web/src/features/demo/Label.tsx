/** "Sample data", on every screen of a sandbox, above open dialogs too (R26). */
import { useEffect, useRef } from 'react'
import { useT } from '../../i18n'

export function Label() {
  const t = useT()
  const ref = useRef<HTMLParagraphElement>(null)

  useEffect(() => {
    const label = ref.current!
    document.documentElement.dataset.demo = ''
    // At the top middle of the phone, where the prototype's status bar has nothing.
    const ph = document.querySelector('.ph')
    const place = () => {
      const box = ph?.getBoundingClientRect()
      if (!box) return
      label.style.top = `calc(${box.top}px + var(--demo-top))`
      label.style.left = `${box.left + box.width / 2}px`
    }
    place()
    addEventListener('resize', place)
    const sized = new ResizeObserver(place)
    if (ph) sized.observe(ph)
    // A popover shares the top layer with dialogs; showing it again puts it in front.
    const raise = () => {
      place()
      if (!label.showPopover) return
      if (label.matches(':popover-open')) label.hidePopover()
      label.showPopover()
    }
    raise()
    const watch = new MutationObserver(raise)
    watch.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['open'] })
    return () => {
      watch.disconnect()
      sized.disconnect()
      removeEventListener('resize', place)
      delete document.documentElement.dataset.demo
    }
  }, [])

  return (
    <p ref={ref} popover="manual" className="demo-label" data-testid="demo.label">
      {t('demo.label')}
    </p>
  )
}
