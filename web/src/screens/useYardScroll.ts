/** A page whose sheet goes up over its plant: the header lies on the picture, and has the page's
 *  own colour once the sheet is under it. */
import { useRef, useState } from 'react'

export function useYardScroll() {
  const scroll = useRef<HTMLDivElement>(null)
  const [covered, setCovered] = useState(false)
  const onScroll = () => {
    const page = scroll.current!
    const sheet = page.querySelector<HTMLElement>('.sheet')!
    const head = page.parentElement!.querySelector<HTMLElement>(':scope > .hd')
    const scene = page.parentElement!.querySelector<HTMLElement>(':scope > .plant-scene')
    if (scene) scene.style.opacity = String(Math.max(0, 1 - page.scrollTop / (page.clientHeight * 0.36)))
    setCovered(sheet.offsetTop - page.scrollTop < (head ? head.offsetTop + head.offsetHeight : 80) + 24)
  }
  return { scroll, onScroll, covered }
}
