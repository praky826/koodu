/** Where a story is told: the yard with a plant that listens, one question, and the recorder
 *  close under it, where the thumb is. */
import { useLayoutEffect, useRef, useState, type ReactNode, type Ref } from 'react'
import { useT } from '../../i18n'
import type { Plant } from '../../ui/plant/species'
import { Hd, Scr } from '../../ui/screen'
import { useYardTime, YardBand } from '../../ui/Yard'
import './memories.css'

/** Less than this and the yard is not worth its room. */
const YARD_LEAST = 120

export function Bars({ at, of }: { at: number; of: number }) {
  return <div className="sgs" aria-hidden="true">{Array.from({ length: of }, (_, n) => <i key={n} className={n < at ? 'on' : ''} />)}</div>
}

export function Booth({ title, small, bars, back, listen, plant, from, heading, question, lang, faint, under, below, children }: {
  title: string
  /** Which step this is, in words. */
  small: string
  bars: { at: number; of: number }
  back: () => void
  listen?: ReactNode
  /** Left out where the room is needed for writing. */
  plant?: Plant
  from: string
  heading?: Ref<HTMLHeadingElement>
  question: string
  lang?: string
  faint?: boolean
  /** What can be done about the question. */
  under?: ReactNode
  below?: ReactNode
  children: ReactNode
}) {
  const mood = useYardTime()
  const box = useRef<HTMLDivElement>(null)
  const yard = useRef<HTMLDivElement>(null)
  const [room, setRoom] = useState(true)
  // The yard gets what the question and the recorder leave over.
  useLayoutEffect(() => {
    const el = box.current!
    const look = () => {
      const parts = [...el.children] as HTMLElement[]
      const taken = parts.reduce((sum, part) => sum + part.offsetHeight, 0) + 16 * (parts.length - 1)
      setRoom(el.clientHeight - taken + (yard.current?.offsetHeight ?? 0) >= YARD_LEAST)
    }
    look()
    const watch = new ResizeObserver(look)
    watch.observe(el)
    for (const part of el.children) watch.observe(part)
    return () => watch.disconnect()
  })
  return (
    <>
      <Hd title={title} small={small} back={back} />
      <Scr pad="4px 20px 16px" className="booth-page">
        <div ref={box} className={`booth ${plant && room ? 'yarded' : ''}`}>
          <Bars {...bars} />
          <div className="booth-card">
            {plant && room && <div ref={yard} className="booth-yard"><YardBand plant={plant} height="100%" tall={150} low={2} mood={mood} fade /></div>}
            <div className="booth-ask" aria-live="polite">
              <div className="rw">
                <p className="sm g">{from}</p>
                {listen}
              </div>
              <h1 ref={heading} tabIndex={-1} lang={lang} style={faint ? { opacity: 0.45 } : undefined}>{question}</h1>
              {under}
            </div>
          </div>
          {children}
          {below}
        </div>
      </Scr>
    </>
  )
}
