/** The top of /play: what there is to play here, how long it takes and how it begins. */
import type { ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { emit } from '../../bus'
import { useT } from '../../i18n'
import { useSync } from '../../live'
import { I } from '../../ui/icons'
import './games.css'

const GAMES: { key: string; icon: ReactNode; to: string }[] = [
  { key: 'riddles', icon: <I.info />, to: '/play/round/riddles?g=' },
  { key: 'photo', icon: <I.pic />, to: '/play/new?g=' },
  { key: 'zombie', icon: <I.shield />, to: '/play/round/zombie?g=' },
  { key: 'words', icon: <I.globe />, to: '/play/round/words?g=' },
  { key: 'scribble', icon: <I.pen />, to: '/play/round/scribble?g=' },
  { key: 'street', icon: <I.path />, to: '/play/new?street&g=' },
  { key: 'hum', icon: <I.snd />, to: '' },
]

export function Hub({ g }: { g: string }) {
  const t = useT()
  const navigate = useNavigate()
  const day = new Date(useSync()?.world.now ?? 0).getDate()
  const go = ({ to }: { to: string }) => (to ? navigate(to + g) : emit('open_call', { group_id: g }))
  const pick = GAMES[day % GAMES.length]
  return (
    <>
      <button type="button" className="game-pick" data-testid="games.pick" onClick={() => go(pick)}>
        <span className="tl bloom">{pick.icon}</span>
        <span className="g">
          <span className="sm">{t('games.today')}</span>
          <b>{t(`games.${pick.key}`)}</b>
          <span>{t(`games.${pick.key}_how`)}</span>
        </span>
      </button>
      <div className="cols" style={{ marginTop: 14 }}>
        {GAMES.filter((game) => game !== pick).map((game) => (
          <button key={game.key} type="button" className="cd rw" data-testid={`games.${game.key}`} onClick={() => go(game)}>
            <span className="tl">{game.icon}</span>
            <span className="g">
              <b>{t(`games.${game.key}`)}</b>
              <span className="mu sm">{t(`games.${game.key}_who`)}</span>
            </span>
            <I.go />
          </button>
        ))}
      </div>
    </>
  )
}
