/** Pieces the Ask and Family map screens share. */
import { useNavigate } from 'react-router-dom'
import type { Group } from '../../api'
import { useT } from '../../i18n'
import { I } from '../../ui/icons'
import { Av } from '../../ui/screen'
import { day } from '../memories/memory'
import { useLabel, type Echo, type Entity } from './data'
import './ask.css'

export function Courtyards({ groups, g, choose }: { groups?: Group[]; g: string; choose: (id: string) => void }) {
  const t = useT()
  if (!groups || groups.length < 2) return null
  return (
    <div className="mem-filter ask-groups" role="group" aria-label={t('memories.filter')}>
      {groups.map((one) => (
        <button key={one.id} type="button" className={`chip ${one.id === g ? 'on' : ''}`} aria-pressed={one.id === g} onClick={() => choose(one.id)}>
          {one.name}
        </button>
      ))}
    </div>
  )
}

const ICONS = { person: I.you, place: I.globe, event: I.heart, thing: I.gift, time: I.book }
export function Face({ one, size = 44 }: { one: Entity; size?: number }) {
  const label = useLabel()
  if (one.kind === 'person') return <Av name={label(one)} id={one.user_id ?? undefined} size={size} />
  const Icon = ICONS[one.kind]
  return <span className={`ask-face ${one.kind}`} style={{ width: size, height: size }} aria-hidden="true"><Icon /></span>
}

/** An echo that something came from. It opens the echo itself. */
export function Source({ echo, quote, line }: { echo: Echo; quote?: string; line?: string }) {
  const t = useT()
  const navigate = useNavigate()
  return (
    <button type="button" className="ask-source" data-testid="ask.source" onClick={() => navigate(`/memories/${echo.open}`, { state: { from: location.pathname + location.search } })}>
      <Av id={echo.author.id} name={echo.author.name} size={36} />
      <span className="g">
        <span className="mu sm">
          <b>{echo.author.name}</b> · {day(echo.at)}{echo.reply ? ` · ${t('ask.a_reply')}` : ''}{echo.call ? ` · ${t('calls.from')}` : ''}
        </span>
        {line && <span className="ask-line" dir="auto">{line}</span>}
        <q dir="auto" lang={echo.lang}>{quote ?? echo.words}</q>
      </span>
      {echo.audio ? <I.play /> : <I.go />}
    </button>
  )
}
