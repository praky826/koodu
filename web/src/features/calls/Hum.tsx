/** Hum and guess, played by talking. It runs on this device only: nothing is sent. */
import { useEffect, useState } from 'react'
import { useT } from '../../i18n'

const TURN_S = 20

export function Hum({ others, onStop }: { others: string[]; onStop: () => void }) {
  const t = useT()
  /** -1: not started. */
  const [turn, setTurn] = useState(-1)
  const [left, setLeft] = useState(TURN_S)

  useEffect(() => {
    if (turn < 0) return
    setLeft(TURN_S)
    const began = Date.now()
    const timer = setInterval(() => setLeft(Math.max(0, TURN_S - Math.floor((Date.now() - began) / 1000))), 250)
    return () => clearInterval(timer)
  }, [turn])

  const who = turn % (others.length + 1) // 0 is you
  return (
    <div
      className="abs"
      style={{ left: 10, right: 10, bottom: 144, height: 226, overflowY: 'auto', background: 'var(--card)', color: 'var(--ink)', borderRadius: 18, padding: 18 }}
    >
      {turn < 0 ? (
        <>
          <h2>{t('ui.call.hum_title')}</h2>
          <p style={{ color: 'var(--mute)', margin: '4px 0 16px' }}>{t('ui.call.hum_text')}</p>
          <button type="button" className="bt b1" onClick={() => setTurn(0)}>
            {t('ui.call.hum_start')}
          </button>
          <button type="button" className="bt b3" onClick={onStop}>
            {t('ui.call.not_now')}
          </button>
        </>
      ) : (
        <>
          <div className="rw">
            <h2 className="g">{who === 0 ? t('ui.call.your_turn') : t('ui.call.humming', { name: others[who - 1] })}</h2>
            <b style={{ fontSize: 30, fontVariantNumeric: 'tabular-nums' }}>{left}</b>
          </div>
          <p style={{ color: 'var(--mute)', margin: '4px 0 16px' }}>{t(who === 0 ? 'ui.call.your_turn_text' : 'ui.call.guess')}</p>
          <button type="button" className="bt b1" onClick={() => setTurn(turn + 1)}>
            {t('ui.call.next_person')}
          </button>
          <button type="button" className="bt b3" onClick={onStop}>
            {t('ui.call.stop_game')}
          </button>
        </>
      )}
    </div>
  )
}
