/** The prototype's ringing screen: the faces, the name and one word. */
import type { ReactNode } from 'react'
import type { Person } from '../../api'
import { SignedInBar } from '../../ui/StatusBar'
import { Av } from '../../ui/screen'

type Props = { kind: 'group' | 'person'; name: string; members: Person[]; line: string; children: ReactNode }

export function Ringing({ kind, name, members, line, children }: Props) {
  return (
    <>
      <div className="full dark" />
      <div style={{ color: '#fff' }}>
        <SignedInBar />
        <div className="abs ct" style={{ top: 'calc(var(--sb) + 134px)', left: 20, right: 20 }}>
          <div style={{ display: 'flex', justifyContent: 'center', gap: 12, marginBottom: 26 }}>
            {kind === 'person' ? (
              <Av name={name} size={120} />
            ) : (
              members.slice(0, 4).map((person) => <Av key={person.id} name={person.name} size={76} />)
            )}
          </div>
          <h1>{name}</h1>
          <p className="dot" style={{ fontSize: 20, marginTop: 6 }}>
            {line}
          </p>
        </div>
        <div className="abs" style={{ left: 0, right: 0, bottom: 60, display: 'flex', justifyContent: 'center' }}>
          {children}
        </div>
      </div>
    </>
  )
}
