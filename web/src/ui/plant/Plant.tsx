import { type Ref, useEffect, useRef } from 'react'
import { drawCourtyard, drawStage, type Effect, type Growing, type Pot } from './draw'
import type { Kind } from './kind'
import { touchPlant } from './touch'
import './plant.css'

type Art = { box: string; html: string; cls: string; label?: string; ref?: Ref<SVGSVGElement> }
const Svg = ({ box, html, cls, label, ref }: Art) => (
  <svg
    ref={ref}
    className={`plant ${cls}`}
    viewBox={box}
    preserveAspectRatio="xMidYMax"
    {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}
    dangerouslySetInnerHTML={{ __html: html }}
  />
)

/** A plant of this stage, with nothing behind it. The stage is written beside it. */
export function Plant({ kind, stage, thumb = false, unfurl = false }: { kind: Kind; stage: number; thumb?: boolean; unfurl?: boolean }) {
  return <Svg {...drawStage(kind, stage, thumb)} cls={`${thumb ? 'thumb' : ''} ${unfurl ? 'unfurl' : ''}`} />
}

/**
 * The group's own plant on its rooftop, which spills past the SVG: clip it in a box.
 * It bends and rustles under a finger, which is only for fun: nothing is sent or counted.
 * `seen` is the pots when this viewer last looked, so what has grown since is bright.
 */
export function Courtyard({ kind, plant, seen, effect, label }: { kind: Kind; plant: Growing; seen: Pot[]; effect: Effect | null; label?: string }) {
  const grew = JSON.stringify(seen) !== JSON.stringify(plant.pots)
  const svg = useRef<SVGSVGElement>(null)
  useEffect(() => touchPlant(svg.current!), [])
  return <Svg ref={svg} {...drawCourtyard(kind, plant, seen, effect)} cls={`${grew ? 'unfurl' : ''} ${effect === 'stir' ? 'stir' : ''}`} label={label} />
}
