/** A page with a picture over it: the first screens. The words, fields and buttons come first;
 *  the picture gets what they leave free, and goes when that is too little. */
import { useCallback, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { Hd, Scr, useSeen, useTextSize } from '../ui/screen'
import './entry.css'

/** The room above and below the words, in the page's own padding. */
const PADS = 24 + 16
/** What `heading` takes, a little too much: so the picture does not come and go. */
const HEADING = 68

/**
 * `most`: how high the picture may be, `least`: under this there is none. `lap`: how far the page
 * lies over its lower edge. `sheet`: with round corners. `form`: something is typed here, so the
 * picture also goes at the largest text and on a very low window.
 */
export function Pictured({ picture, most, least = 120, keep = 0, lap = 32, sheet = true, form = false, back, title = '', small, right, heading, focus, children }: {
  picture: (height: number) => ReactNode
  most: number | ((page: number) => number)
  least?: number
  /** So high it stays even if the page then has to scroll. */
  keep?: number
  lap?: number
  sheet?: boolean
  form?: boolean
  back?: string | (() => void)
  title?: ReactNode
  small?: ReactNode
  right?: ReactNode
  /** The page's one title: over its words, or in the header where there is no picture. */
  heading?: string
  focus?: RefObject<HTMLHeadingElement | null>
  children: ReactNode
}) {
  const words = useRef<HTMLDivElement>(null)
  const size = useTextSize()
  const [height, setHeight] = useState(0)
  const [dock, setDock] = useState(0)
  const measure = useCallback(() => {
    const scr = words.current?.closest('.scr')
    if (!scr) return
    const page = scr.closest('.ui')!.clientHeight
    const tall = (el: Element | null | undefined) => el?.getBoundingClientRect().height ?? 0
    const places = scr.closest('.ph')?.querySelector('.dk')
    const under = places && places.getBoundingClientRect().top > page / 2 ? tall(places) : 0
    setDock(under)
    const free = page - under - tall(words.current) - tall(scr.querySelector(':scope > .foot-slot')) - tall(scr.querySelector(':scope > .foot-room')) - PADS + lap - (heading && !words.current!.querySelector('h1') ? HEADING : 0)
    const typing = (window.visualViewport?.height ?? innerHeight) < innerHeight * 0.8
    const small = size === 3 || page < 560
    const none = typing || (form && small) || (free < least && (small || !keep))
    setHeight(none ? 0 : Math.round(Math.min(small ? free : Math.max(free, keep), typeof most === 'number' ? most : most(page))))
  }, [most, least, keep, lap, form, size, heading])
  useLayoutEffect(() => {
    const scr = words.current!.closest('.scr')!
    const watch = new ResizeObserver(measure)
    for (const el of [words.current!, scr.closest('.ui')!, ...scr.querySelectorAll(':scope > .foot-slot, :scope > .foot-room')]) watch.observe(el)
    measure()
    return () => watch.disconnect()
  }, [measure])
  useSeen(measure)
  return (
    <>
      {height > 0 && picture(height)}
      <Scr className={`${height ? 'with-picture' : ''} ${height && sheet ? 'lap' : ''}`} style={height ? { top: height - lap } : undefined}
        pad={`${height ? 24 : 4}px 20px ${16 + dock}px`}>
        <div ref={words}>
          {heading && height > 0 && <h1 ref={focus} tabIndex={-1}>{heading}</h1>}
          {children}
        </div>
      </Scr>
      <Hd title={heading && !height ? <span ref={focus} tabIndex={-1}>{heading}</span> : title} small={small} back={back} right={right} clear={height > 0} over={height > 0 && !!title} />
    </>
  )
}
