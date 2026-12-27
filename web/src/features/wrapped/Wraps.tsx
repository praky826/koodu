/** Weekly wraps, inside Memories: every courtyard's week, finished or still going on. */
import { Navigate, useNavigate } from 'react-router-dom'
import { useT } from '../../i18n'
import { useLoad } from '../../live'
import { useTulsis, type TulsiState } from '../../tulsi'
import { I } from '../../ui/icons'
import { Mini } from '../../ui/plant/stage'
import { Sample } from '../../ui/screen'
import { Tip } from '../../ui/Tip'
import { spanOf } from './dates'
import type { Wrap } from './types'
import './wrapped.css'

function Finished({ wrap, plant, d }: { wrap: Wrap; plant?: TulsiState; d: number }) {
  const t = useT()
  const navigate = useNavigate()
  return (
    <button type="button" className="wrap-big in" style={{ '--d': d } as React.CSSProperties} data-testid="wraps.open" onClick={() => navigate(`/wrapped/${wrap.group_id}?week=${wrap.week_start}`)}>
      {wrap.image ? <img className="full" src={wrap.image} alt="" /> : plant && <span className="wrap-plant"><Mini plant={plant} w={170} h={190} bare /></span>}
      <span className="wrap-dim" />
      <span className="wrap-words">
        <span className="sm">{spanOf(wrap.week_start!)}</span>
        <b>{wrap.name}</b>
        <span>{wrap.title}</span>
        <Sample source={wrap.source}>{t('wrapped.sample')}</Sample>
        <span className="wrap-play">
          <I.play />
          {t('wrapped.tab.play')}
        </span>
      </span>
    </button>
  )
}

/** /wraps, for older links: the same list lives in Memories now. */
export const Wraps = () => <Navigate to="/memories?kind=wraps" replace />

export function WrapList({ g = '' }: { g?: string }) {
  const t = useT()
  const navigate = useNavigate()
  const { data } = useLoad<Wrap[]>('/wraps', ['wrapped', 'plant'])
  const { data: tulsis } = useTulsis()
  const plant = (id: string) => tulsis?.find((p) => p.group_id === id)
  const mine = data?.filter((w) => !g || w.group_id === g)
  const ready = mine?.filter((w) => w.ready) ?? []
  const going = mine?.filter((w) => w.so_far) ?? []

  return (
    <div data-testid="wraps">
      <Tip id="wraps" />
      <p>{t('wrapped.tab.sub')}</p>
      {!data && (
        <div className="st" style={{ marginTop: 20 }} role="status" aria-label={t('wrapped.tab.wait')}>
          <div className="skel" style={{ minHeight: 230 }} />
          <div className="skel" />
        </div>
      )}
      {data && !ready.length && (
        <div className="cd empty" style={{ marginTop: 20 }}>
          <I.gift />
          <h3>{t('wrapped.tab.empty')}</h3>
          <p style={{ marginTop: 6 }}>{t('wrapped.tab.empty_text')}</p>
          {!going.length && (
            <button type="button" className="bt b1" style={{ marginTop: 16 }} onClick={() => navigate('/')}>
              {t('wrapped.tab.home')}
            </button>
          )}
        </div>
      )}
      {going.length > 0 && (
        <>
          <div className="sec">
            <h2>{t('wrapped.tab.going')}</h2>
          </div>
          <p className="sm" style={{ marginBottom: 12 }}>{t('wrapped.tab.going_text')}</p>
          <div className="cols">
            {going.map((w, n) => (
              <button key={w.group_id} type="button" className="gr in" style={{ '--d': n } as React.CSSProperties} data-testid="wraps.so_far" onClick={() => navigate(`/wrapped/${w.group_id}?week=${w.so_far!.week_start}`)}>
                {w.so_far!.image ? (
                  <img src={w.so_far!.image} alt="" style={{ width: 116, objectFit: 'cover', flex: 'none' }} />
                ) : (
                  plant(w.group_id) && <Mini plant={plant(w.group_id)!} w={116} h={138} />
                )}
                <span className="tx">
                  <b style={{ fontSize: 21 }}>{w.name}</b>
                  <span className="mu sm">{spanOf(w.so_far!.week_start, true)}</span>
                  <span style={{ color: 'var(--sprout)', fontWeight: 600, fontSize: 16.5 }}>{t('wrapped.tab.peek')}</span>
                </span>
              </button>
            ))}
          </div>
        </>
      )}
      {ready.length > 0 && (
        <>
          <div className="sec">
            <h2>{t('wrapped.tab.finished')}</h2>
          </div>
          <div className="cols">
            {ready.map((w, n) => (
              <Finished key={w.group_id} wrap={w} plant={plant(w.group_id)} d={n} />
            ))}
          </div>
        </>
      )}
    </div>
  )
}
