import { drawCourtyard, drawStage, type Effect, type Growing, type Pot } from './draw'
import './plant.css'

const Svg = ({ box, html, cls, label }: { box: string; html: string; cls: string; label?: string }) => (
  <svg
    className={`plant ${cls}`}
    viewBox={box}
    preserveAspectRatio="xMidYMax"
    {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}
    dangerouslySetInnerHTML={{ __html: html }}
  />
)

/** A plant of this stage, with nothing behind it. The stage is written beside it. */
export function Plant({ stage, thumb = false, unfurl = false }: { stage: number; thumb?: boolean; unfurl?: boolean }) {
  return <Svg {...drawStage(stage, thumb)} cls={`${thumb ? 'thumb' : ''} ${unfurl ? 'unfurl' : ''}`} />
}

/**
 * The group's own plant on its rooftop, which spills past the SVG: clip it in a box.
 * `seen` is the pots when this viewer last looked, so what has grown since is bright.
 */
export function Courtyard({ plant, seen, effect, label }: { plant: Growing; seen: Pot[]; effect: Effect | null; label?: string }) {
  const grew = JSON.stringify(seen) !== JSON.stringify(plant.pots)
  return <Svg {...drawCourtyard(plant, seen, effect)} cls={`${grew ? 'unfurl' : ''} ${effect === 'stir' ? 'stir' : ''}`} label={label} />
}
