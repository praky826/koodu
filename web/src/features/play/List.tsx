import { useNavigate, useSearchParams } from 'react-router-dom'
import type { Group } from '../../api'
import { useT } from '../../i18n'
import { useLoad } from '../../live'
import { I } from '../../ui/icons'
import { Hd, Scr } from '../../ui/screen'
import { Tip } from '../../ui/Tip'
import { Hub } from '../games/Hub'
import { MORE_GAMES } from '../games/shown'
import type { Play } from './types'

export function List() {
  const t = useT()
  const navigate = useNavigate()
  const g = useSearchParams()[0].get('g') ?? ''
  const { data: group } = useLoad<Group>(`/groups/${g}`)
  const { data, error } = useLoad<Play[]>(`/groups/${g}/games`, ['plant'])
  const said = (p: Play) =>
    p.mine
      ? t(!p.clue_count ? 'play.draft_card' : p.state === 'done' ? 'play.revealed' : 'play.wait_card')
      : p.state === 'done'
        ? (p.answer ?? '')
        : t(p.solved ? 'play.solved_card' : 'play.open_card')
  const rows = (title: string, plays: Play[]) =>
    plays.length > 0 && (
      <>
        <div className="sec">
          <h3>{title}</h3>
        </div>
        <div className="st">
          {plays.map((p) => (
            <button key={p.id} type="button" className="cd rw play-row" data-testid="play.game" onClick={() => navigate(`/play/${p.id}`)}>
              <img src={`/api/games/${p.id}/image`} alt="" />
              <span className="g">
                <b style={{ fontSize: 20 }}>{said(p)}</b>
                <br />
                <span className="mu sm">{p.mine ? t('play.by_you') : t('play.by', { name: p.by })}</span>
              </span>
              <I.go />
            </button>
          ))}
        </div>
      </>
    )
  return (
    <>
      <Hd title={group?.name ?? ''} back={g ? `/g/${g}` : '/'} />
      <Scr pad="0 18px 130px">
        <h1 style={{ marginBottom: 14 }}>{t(MORE_GAMES ? 'games.title' : 'play.title')}</h1>
        {MORE_GAMES ? (
          <>
            <Tip id="games" />
            <Hub g={g} />
            <div className="sec"><h2>{t('play.title')}</h2></div>
          </>
        ) : (
          <p className="mu">{t('games.photo_how')}</p>
        )}
        {!data && !error && <div className="skel" style={{ marginTop: 20 }} role="status" aria-label={t('play.loading')} />}
        {(error || data?.length === 0) && (
          <div className="cd empty" style={{ marginTop: 20 }}>
            <I.pic />
            <h3>{t(error ? 'play.gone' : 'play.empty')}</h3>
            {!error && <p style={{ margin: '6px 0 14px' }}>{t('play.empty_text')}</p>}
          </div>
        )}
        {!!data && !error && <button type="button" className="bt b2" style={{ marginTop: 14 }} data-testid="play.new" onClick={() => navigate(`/play/new?g=${g}`)}><I.pic />{t('play.new')}</button>}
        {data && rows(t('play.list_open'), data.filter((p) => p.state === 'open'))}
        {data && rows(t('play.list_done'), data.filter((p) => p.state === 'done'))}
      </Scr>
    </>
  )
}
