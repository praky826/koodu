/** The courtyard as a still picture: the yard, a plant standing in it, perhaps a name board. */
import type { ReactNode } from 'react'
import { useMe } from '../auth'
import { useSync } from '../live'
import type { Plant } from './plant/species'
import { Mini } from './plant/stage'

/** 'dawn' from six to six in the person's own time zone, by the server's clock; else 'night'. */
export function useYardTime(): 'dawn' | 'night' {
  const me = useMe()
  const now = useSync()?.world.now
  if (!now) return 'night'
  const hour = Number(new Date(now).toLocaleString('en-GB', { hour: '2-digit', hourCycle: 'h23', timeZone: me.tz }))
  return hour >= 6 && hour < 18 ? 'dawn' : 'night'
}

/**
 * `height`: any CSS length. `tall`: how high the plant's picture is. `at`: where it stands, from
 * the left. `board`: words on a wooden board above it; `pale` while they are only a suggestion.
 * `fade`: into the page below. Decoration: say in words what it shows. Words laid over it need
 * their own dark ground (#0d1813 at 65% or more).
 */
export function YardBand({ plant, height, tall = 170, at = '50%', low = 6, mood = 'night', board, pale = false, fade = false, className = '', children }: {
  plant?: Plant
  height: number | string
  tall?: number
  at?: string
  /** How far above the lower edge the pot stands. */
  low?: number
  mood?: 'dawn' | 'night'
  board?: string
  pale?: boolean
  fade?: boolean
  className?: string
  children?: ReactNode
}) {
  return (
    <div className={`yard-band ${fade ? 'fade' : ''} ${className}`} style={{ height }}>
      <img className="bg" src={`/plants/yard-${mood === 'dawn' ? 'day' : 'dusk'}.webp`} alt="" />
      {board !== undefined && <><span className="board-cords" aria-hidden="true" /><span className={`board ${pale ? 'pale' : ''}`} aria-hidden="true">{board}</span></>}
      {plant && <span className="stand" style={{ left: at, bottom: low, zIndex: 1 }}><Mini plant={plant} w={tall * 0.8} h={tall} bare /></span>}
      {children}
    </div>
  )
}
