import { drawPlant } from './draw'
import './plant.css'

/**
 * Without a label the drawing is decoration: the stage is written beside it.
 * With `scene` it stands on its rooftop, which spills past the SVG: clip it in a box.
 */
export function Plant({
  stage,
  progress = 0,
  thumb = false,
  scene = false,
  unfurl = false,
  label,
}: {
  stage: number
  progress?: number
  thumb?: boolean
  scene?: boolean
  unfurl?: boolean
  label?: string
}) {
  const { box, html } = drawPlant(stage, progress, { thumb, scene, grew: unfurl })
  return (
    <svg
      className={`plant ${thumb ? 'thumb' : ''} ${unfurl ? 'unfurl' : ''}`}
      viewBox={box}
      preserveAspectRatio="xMidYMax"
      {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  )
}
