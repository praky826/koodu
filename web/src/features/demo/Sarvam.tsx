/** Which Sarvam models work behind each feature. It follows the calls in server/koodu/ai:
 *  change it when they change. Product names are never translated. */
import { useState } from 'react'
import { useLocation } from 'react-router-dom'
import { useT } from '../../i18n'
import { useLoad } from '../../live'
import { Sheet } from '../../ui'
import { STOPS } from './stops'

const WRITER = 'Sarvam 105B'
const GATE = 'Prism'
const VOICE = 'Bulbul v4'
const EAR = 'Saaras v4'
const DICTATE = 'Dictate'
const TRANSLATE = 'Sarvam Translate'
const EYE = 'Gemma 4 · Token Factory'

/** Stop: [product, what it does there]. A stop without any has no AI. */
const USED: Record<string, [string, string][]> = {
  courtyard: [],
  scene: [[DICTATE, 'write'], [TRANSLATE, 'translate']],
  share: [[DICTATE, 'write']],
  call: [[EYE, 'look'], [WRITER, 'news'], [GATE, 'check_call'], [VOICE, 'speak'], [EAR, 'hear'], ['Voice Agents', 'ring']],
  echo: [[DICTATE, 'write'], [WRITER, 'title'], [GATE, 'true'], [TRANSLATE, 'translate'], [VOICE, 'read']],
  ask: [['EmbeddingGemma 2 · Token Factory', 'find'], [EYE, 'answer'], [GATE, 'true'], [EAR, 'question'], [VOICE, 'read']],
  group: [[EAR, 'record'], [EYE, 'keep'], [GATE, 'true']],
  game: [[EYE, 'clues'], [GATE, 'guess']],
  quest: [[WRITER, 'quest'], [GATE, 'pick'], [TRANSLATE, 'translate'], [VOICE, 'read']],
  wrap: [[WRITER, 'wrap'], [VOICE, 'read']],
}

function List({ stop }: { stop: string }) {
  const t = useT()
  if (!USED[stop].length) return <p>{t('demo.ai_none')}</p>
  return (
    <ul className="ai-list">
      {USED[stop].map(([product, job]) => (
        <li key={product}><b>{product}</b> <span>{t(`demo.j_${job}`)}</span></li>
      ))}
    </ul>
  )
}

/** Said plainly when this site runs on samples. */
function Samples() {
  const t = useT()
  const { data } = useLoad<{ live: boolean }>('/demo/ai')
  return data && !data.live ? <p className="ai-samples">{t('demo.ai_off')}</p> : null
}

/** On the guide's card: the stop it is at. */
export function AiHere({ stop }: { stop: string }) {
  return (
    <div className="ai-here" data-testid="guide.ai-list">
      <List stop={stop} />
      {USED[stop].length > 0 && <Samples />}
    </div>
  )
}

const WHERE: [RegExp, string][] = [
  [/^\/moments\/new/, 'share'], [/^\/moments/, 'scene'], [/\/ajji$/, 'call'], [/^\/memories/, 'echo'],
  [/^\/(ask|map)/, 'ask'], [/^\/play/, 'game'], [/^\/quest/, 'quest'], [/wrap/, 'wrap'],
]

/** For someone who looks around alone: every feature, with the one on this screen open. */
export function AiSheet() {
  const t = useT()
  const { pathname } = useLocation()
  const [open, setOpen] = useState(false)
  const here = WHERE.find(([path]) => path.test(pathname))?.[1] ?? 'courtyard'
  return (
    <>
      <button type="button" className="ai-tab" data-testid="demo.ai" aria-label={t('demo.ai')} onClick={() => setOpen(true)}>AI</button>
      {open && (
        <Sheet x title={t('demo.ai')} onClose={() => setOpen(false)}>
          <Samples />
          {STOPS.map(({ id }) => (
            <details key={id} className="more" open={id === here} data-testid={`demo.ai-${id}`}>
              <summary>{t(`demo.g_${id}`)}</summary>
              <List stop={id} />
            </details>
          ))}
        </Sheet>
      )}
    </>
  )
}
