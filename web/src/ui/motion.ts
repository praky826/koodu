/** Movement that a style sheet cannot do. Everything here keeps still under reduced motion. */
import { useLayoutEffect, useRef } from 'react'

export const calmNow = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/** Cards slide to their new places when their order changes. `order` names them, in order. */
export function useSlide(order: string) {
  const box = useRef<HTMLDivElement>(null)
  const last = useRef<{ order: string; at: Map<string, { x: number; y: number }> }>(undefined)
  useLayoutEffect(() => {
    const cards = [...(box.current?.children ?? [])] as HTMLElement[]
    const at = new Map(cards.map((card) => [card.dataset.id ?? '', { x: card.offsetLeft, y: card.offsetTop }]))
    const before = last.current
    last.current = { order, at }
    if (!before || before.order === order || calmNow()) return
    for (const card of cards) {
      const [from, to] = [before.at.get(card.dataset.id ?? ''), at.get(card.dataset.id ?? '')!]
      if (!from || (from.x === to.x && from.y === to.y)) continue
      card.animate([{ transform: `translate(${from.x - to.x}px, ${from.y - to.y}px)` }, { transform: 'none' }],
        { duration: 480, easing: 'cubic-bezier(.2, .8, .2, 1)' })
    }
  }, [order])
  return box
}
