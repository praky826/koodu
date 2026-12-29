/** While it rings: the yard at night, the faces with two slow rings round them, the name and one
 *  steady word. For whoever calls, also something to ask first. Never who did not pick up. */
import type { CSSProperties, ReactNode } from 'react'
import type { Person } from '../../api'
import { useMe } from '../../auth'
import { useT } from '../../i18n'
import { Av } from '../../ui/screen'
import { useQuestion } from './question'

type Who = { kind: 'group' | 'person'; id: string; name: string; members: Person[] }

/** One face, or some of a group's, one over the other, and how many more there are. */
export function Faces({ kind, id, name, members, size, most = 4 }: Who & { size: number; most?: number }) {
  if (kind === 'person') return <Av id={id} name={name} size={size} />
  const more = members.length - most
  return (
    <span className="ring-pile" style={{ '--size': `${size}px` } as CSSProperties}>
      {members.slice(0, most).map((person) => <span key={person.id}><Av id={person.id} name={person.name} size={size} /></span>)}
      {more > 0 && <span><span className="av more" style={{ width: size, height: size }}>+{more}</span></span>}
    </span>
  )
}

/** The night behind a call. */
export const Night = () => <div className="ring-night" aria-hidden="true"><img src="/plants/yard-dusk.webp" alt="" /></div>

/** `asks`: on the caller's phone alone; `title`: a story of theirs to ask about. */
export function Ringing({ line, asks = false, title, ...who }: Who & { line: string; asks?: boolean; title?: string }) {
  const t = useT()
  const question = useQuestion()
  return (
    <div className="ring-scene">
      <div className="ring-who">
        <span className={`ring-face on ${who.kind}`}><Faces {...who} size={who.kind === 'person' ? 144 : 88} /></span>
        <h1>{who.name}</h1>
        <p className="ring-line" role="status">{line}</p>
      </div>
      {asks && (
        <div className="ring-ask">
          <span className="sm">{t('calls.ask')}</span>
          <p className="lead">{title ? t('ui.call.ask_about', { title }) : t(question)}</p>
        </div>
      )}
    </div>
  )
}

/** In the demo, from the first second: nobody is rung and nothing is heard. */
export function SampleCall({ fake }: { fake: boolean }) {
  const t = useT()
  const demo = useMe().is_demo
  if (!demo && !fake) return null
  return <p className="ct" data-testid="calls.fake-label"><span className="sample">{t(demo ? 'calls.sample' : 'calls.fake')}</span></p>
}

/** A round button with its word under it. */
export function Round({ colour = '', word, label, icon, size = 64, ...props }: { colour?: string; word: string; label: string; icon: ReactNode; size?: number; pressed?: boolean; testid?: string; onClick: () => void }) {
  return (
    <div className="ring-round">
      <button type="button" className={colour} data-testid={props.testid} aria-label={label} aria-pressed={props.pressed} style={{ width: size, height: size }} onClick={props.onClick}>{icon}</button>
      <span aria-hidden="true">{word}</span>
    </div>
  )
}
