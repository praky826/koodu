import { drawPlant } from './draw'
import './plant.css'

/** Without a label the drawing is decoration: the stage is written beside it. */
export function Plant({
  stage,
  progress = 0,
  thumb = false,
  unfurl = false,
  label,
}: {
  stage: number
  progress?: number
  thumb?: boolean
  unfurl?: boolean
  label?: string
}) {
  const { box, html } = drawPlant(stage, progress, thumb)
  return (
    <svg
      className={`plant ${unfurl ? 'unfurl' : ''}`}
      viewBox={box}
      {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  )
}
