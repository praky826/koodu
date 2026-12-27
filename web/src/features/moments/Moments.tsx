/** The Moments tab: take one, open the new ones, look back at the rest. */
import { useNavigate } from 'react-router-dom'
import { useT } from '../../i18n'
import { useLoad, useSync } from '../../live'
import { Button } from '../../ui'
import { I } from '../../ui/icons'
import { Scr } from '../../ui/screen'
import { Tip } from '../../ui/Tip'
import { ago, type Courtyard } from './types'

export function Moments() {
  const t = useT()
  const navigate = useNavigate()
  const now = useSync()?.world.now
  const { data } = useLoad<Courtyard[]>('/moments', ['plant'])
  const open = (group: string, at?: string) =>
    navigate(`/moments/g/${group}${at ? `?at=${at}` : ''}`, { state: { from: '/moments' } })
  const fresh = data?.filter((yard) => yard.new) ?? []
  const full = data?.filter((yard) => yard.items.length) ?? []

  return (
    <Scr top={0} pad="calc(var(--sb) + 16px) 18px 130px">
      <h1>{t('moments.title')}</h1>
      <p style={{ margin: '6px 0 16px' }}>{t('moments.intro')}</p>
      <Tip id="moments" />
      <button type="button" className="bt bc" data-testid="moments.take" onClick={() => navigate('/moments/new', { state: { from: '/moments' } })}>
        <I.cam />
        {t('moments.take')}
      </button>

      {!data && <div className="skel" style={{ marginTop: 24, height: 260 }} />}

      {fresh.length > 0 && (
        <div className={`moments-piles ${fresh.length === 1 ? 'one' : ''}`}>
          {fresh.map((yard) => (
            <div key={yard.id}>
              <button
                type="button"
                className="pile"
                data-testid="moments.pile"
                aria-label={yard.new === 1 ? t('moments.open_one', { group: yard.name }) : t('moments.open', { n: yard.new, group: yard.name })}
                onClick={() => open(yard.id)}
              >
                {yard.items
                  .filter((moment) => moment.new)
                  .slice(0, 3)
                  .reverse()
                  .map((moment) => (
                    <span key={moment.id}>
                      <img className="full" src={moment.image_url} alt="" />
                      <span className="shade" />
                    </span>
                  ))}
                <em className="moments-count">{yard.new === 1 ? t('moments.new_one') : t('moments.new', { n: yard.new })}</em>
              </button>
              <p className="ct">
                <b style={{ color: 'var(--ink)' }}>{yard.name}</b>
              </p>
            </div>
          ))}
        </div>
      )}

      {data && !full.length && (
        <div className="cd empty" style={{ marginTop: 24 }}>
          <I.pic />
          <h3>{t(data.length ? 'moments.empty' : 'moments.no_group')}</h3>
          <p style={{ marginTop: 6 }}>{t(data.length ? 'moments.empty_help' : 'moments.no_group_help')}</p>
          {!data.length && (
            <Button variant="ghost" style={{ marginTop: 14 }} onClick={() => navigate('/')}>
              {t('moments.go_home')}
            </Button>
          )}
        </div>
      )}

      {full.map((yard) => (
        <section key={yard.id}>
          <div className="sec">
            <h2>{yard.name}</h2>
          </div>
          <div className="moments-grid">
            {yard.items.map((moment) => (
              <button
                key={moment.id}
                type="button"
                aria-label={t('moments.photo_from', { name: moment.mine ? t('ui.common.you') : moment.from.name, when: ago(moment.at, now) })}
                onClick={() => open(yard.id, moment.id)}
              >
                <img src={moment.image_url} alt="" loading="lazy" />
                {moment.new && <span className="chip on">{t('moments.new_mark')}</span>}
                {moment.voice_url && <I.mic />}
              </button>
            ))}
          </div>
        </section>
      ))}

      <div className="sec">
        <h2>{t('moments.two_kinds')}</h2>
      </div>
      <div className="cd st">
        <div className="rw">
          <span className="tl">
            <I.leaf />
          </span>
          <span className="g">
            <b>{t('moments.kind.moment')}</b>
            <br />
            <span className="mu sm">{t('moments.kind.moment_help')}</span>
          </span>
        </div>
        <div className="rw">
          <span className="tl bloom">
            <I.pic />
          </span>
          <span className="g">
            <b>{t('moments.kind.snap')}</b>
            <br />
            <span className="mu sm">{t('moments.kind.snap_help')}</span>
          </span>
        </div>
      </div>
    </Scr>
  )
}
