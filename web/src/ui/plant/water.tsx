/** A watering can that comes in over the plant and waters it, when a task is finished (screens/Group.tsx). */
import type { CSSProperties } from 'react'
import bounds from './bounds.json'
import type { Species } from './species'

const SOIL = 0.605 // where the soil is, as a part of every picture (species.ts)
const DROPS = Array.from({ length: 22 }, (_, n) => n)

/** It sits inside the plant's picture: the water starts just above the top leaf and ends in the soil. */
export function Water({ species, day, onDone }: { species: Species; day: number; onDone: () => void }) {
  const from = Math.min(bounds[species].top[day - 1] - 0.02, 0.5)
  return (
    <div className="plant-water" data-testid="plant.water" style={{ top: `${from * 100}%`, height: `${(SOIL - from) * 100}%` }}>
      {DROPS.map((n) => (
        <i key={n} style={{ '--n': n, '--side': ((n * 7) % 5) - 2 } as CSSProperties} />
      ))}
      <b />
      {/* The mouth of its spout, when tipped, is at 11.5, 64: that point sits where the water starts. */}
      <svg viewBox="0 0 120 90" onAnimationEnd={onDone}>
        <defs>
          <linearGradient id="can-side" x1="0" x2="1">
            <stop offset="0" stopColor="#3f6f5e" />
            <stop offset=".35" stopColor="#8fc2a8" />
            <stop offset="1" stopColor="#2f5a4b" />
          </linearGradient>
          <linearGradient id="can-spout" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#8fc2a8" />
            <stop offset="1" stopColor="#35634f" />
          </linearGradient>
        </defs>
        {/* handles */}
        <path d="M95 40C114 36 116 68 93 68" fill="none" stroke="#3f6f5e" strokeWidth="6" strokeLinecap="round" />
        <path d="M60 34C62 14 88 14 92 34" fill="none" stroke="#5d9880" strokeWidth="5.500" strokeLinecap="round" />
        {/* spout and its sprinkler head */}
        <path d="M58 62L17 27L22 22L60 48Z" fill="url(#can-spout)" />
        <ellipse cx="17.500" cy="22.500" rx="5" ry="10.500" transform="rotate(-45 17.5 22.5)" fill="#c9a15a" />
        <ellipse cx="15.800" cy="20.800" rx="2.600" ry="8" transform="rotate(-45 15.8 20.8)" fill="#8d6a2f" />
        {/* body */}
        <path d="M54 36H98L95 72C95 79 57 79 57 72Z" fill="url(#can-side)" />
        <ellipse cx="76" cy="36" rx="22" ry="5.500" fill="#9fd0b6" />
        <ellipse cx="76" cy="36.500" rx="18" ry="3.800" fill="#234437" />
        <path d="M56 45C62 49 90 49 97 45" fill="none" stroke="#c9a15a" strokeWidth="2.200" />
        <path d="M57 66C63 70 89 70 95.5 66" fill="none" stroke="#c9a15a" strokeWidth="2.200" />
      </svg>
    </div>
  )
}
