/** /play/round/:game?g= : a few cards, for people sitting together or on a call. What anybody
 *  answers stays on this screen; the courtyard only hears that a game was played. */
import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { api, type ApiError } from '../../api'
import { useT } from '../../i18n'
import { useLoad } from '../../live'
import { Button, toast } from '../../ui'
import { Foot, Hd, Scr } from '../../ui/screen'

type Card = { q: string; a?: string; options?: string[] }

export function Round() {
  const t = useT()
  const navigate = useNavigate()
  const { game = '' } = useParams()
  const g = useSearchParams()[0].get('g') ?? ''
  const { data, error } = useLoad<{ cards: Card[] }>(`/groups/${g}/play/${game}`)
  const [at, setAt] = useState(0)
  const [open, setOpen] = useState(false)
  const [picks, setPicks] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  if (error) return <Hd title={t(error.messageKey)} back="/" />
  const head = <Hd title={t(`games.${game}`)} back={`/play?g=${g}`} />
  if (!data) return head
  const card = data.cards[at]
  const last = at === data.cards.length - 1
  const next = async () => {
    if (!last) {
      setAt(at + 1)
      setOpen(false)
      return
    }
    setBusy(true)
    try {
      await api('POST', `/groups/${g}/play/${game}/done`)
      navigate(`/g/${g}`, { replace: true, state: { contact: 'round' } })
    } catch (problem) {
      toast(t((problem as ApiError).messageKey))
      setBusy(false)
    }
  }
  const waits = (card.a && !open) || (card.options && !picks[at])
  return (
    <>
      {head}
      <Scr pad="0 18px 150px">
        <p className="sm" aria-live="polite">{t('games.card', { n: at + 1, all: data.cards.length })}</p>
        {game === 'scribble' ? (
          <Scribble key={at} word={card.q} open={open} onOpen={() => setOpen(true)} />
        ) : (
          <div className="cd game-card" key={at}>
            <h1>{card.q}</h1>
            {card.a && open && <p className="game-answer" role="status">{card.a}</p>}
          </div>
        )}
        {card.options && (
          <div className="st" style={{ marginTop: 14 }}>
            {card.options.map((option) => (
              <button key={option} type="button" className={`op ${picks[at] === option ? 'on' : ''}`} aria-pressed={picks[at] === option}
                onClick={() => setPicks(Object.assign([...picks], { [at]: option }))}>
                <i /><span className="g">{option}</span>
              </button>
            ))}
            {picks[at] && <p className="ct">{t('games.argue')}</p>}
          </div>
        )}
      </Scr>
      <Foot>
        {waits && card.a ? (
          <Button data-testid="games.answer" onClick={() => setOpen(true)}>{t('games.answer')}</Button>
        ) : (
          <Button disabled={busy || !!waits || (game === 'scribble' && !open)} data-testid="games.next" onClick={() => void next()}>{t(last ? 'games.finish' : 'games.next')}</Button>
        )}
      </Foot>
    </>
  )
}

/** One draws, the others guess. The word is hidden until the drawer asks for it. */
function Scribble({ word, open, onOpen }: { word: string; open: boolean; onOpen: () => void }) {
  const t = useT()
  const canvas = useRef<HTMLCanvasElement>(null)
  const [peek, setPeek] = useState(false)
  const pen = useRef<[number, number] | null>(null)
  useEffect(() => {
    const cv = canvas.current!
    cv.width = cv.clientWidth * 2
    cv.height = cv.clientHeight * 2
  }, [])
  const at = (event: PointerEvent): [number, number] => {
    const box = canvas.current!.getBoundingClientRect()
    return [(event.clientX - box.left) * 2, (event.clientY - box.top) * 2]
  }
  const draw = (event: PointerEvent) => {
    if (!pen.current) return
    const q = canvas.current!.getContext('2d')!
    const to = at(event)
    q.strokeStyle = '#cfe8a6'
    q.lineWidth = 9
    q.lineCap = q.lineJoin = 'round'
    q.beginPath()
    q.moveTo(...pen.current)
    q.lineTo(...to)
    q.stroke()
    pen.current = to
  }
  const clear = () => canvas.current!.getContext('2d')!.clearRect(0, 0, 9999, 9999)
  return (
    <>
      <div className="rw" style={{ margin: '8px 0 12px' }}>
        <button type="button" className={`chip ${peek ? 'on' : ''}`} aria-expanded={peek} onClick={() => setPeek(!peek)}>{peek ? word : t('games.peek')}</button>
        <button type="button" className="chip" onClick={clear}>{t('games.clear')}</button>
      </div>
      <canvas ref={canvas} className="game-pad" role="img" aria-label={t('games.pad')}
        onPointerDown={(event) => { event.currentTarget.setPointerCapture(event.pointerId); pen.current = at(event); setPeek(false) }}
        onPointerMove={draw} onPointerUp={() => (pen.current = null)} onPointerCancel={() => (pen.current = null)} />
      {open ? <h2 className="ct" role="status" style={{ marginTop: 14 }}>{word}</h2> : <Button variant="ghost" style={{ marginTop: 14 }} onClick={onOpen}>{t('games.guessed')}</Button>}
    </>
  )
}
