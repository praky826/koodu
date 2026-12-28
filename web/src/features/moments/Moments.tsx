/** The Moments tab: take one, open the new ones, look back at the rest. */
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useT } from '../../i18n'
import { useLoad, useSync } from '../../live'
import { Button, Sheet } from '../../ui'
import { I } from '../../ui/icons'
import { Scr } from '../../ui/screen'
import { MomentEntry } from '../journal/Feed'
import { ago, type Courtyard } from './types'

const STEP = 8

export function Moments() {
  const t = useT()
  const navigate = useNavigate()
  const now = useSync()?.world.now
  const [shown, setShown] = useState(STEP)
  const [choosing, setChoosing] = useState(false)
  const { data, reload } = useLoad<Courtyard[]>('/moments', ['plant'])
  const open = (group: string, at?: string) =>
    navigate(`/moments/g/${group}${at ? `?at=${at}` : ''}`, { state: { from: '/moments' } })
  const fresh = data?.filter((yard) => yard.new) ?? []
  const full = data?.filter((yard) => yard.items.length) ?? []
  // Every courtyard's together, newest first. One sent to several shows once.
  const once = new Set<string>()
  const recent = full
    .flatMap((yard) => yard.items.map((moment) => ({ moment, yard })))
    .sort((a, b) => b.moment.at.localeCompare(a.moment.at))
    .filter(({ moment }) => !once.has(moment.id) && once.add(moment.id))

  return (
    <Scr top={0} pad="calc(var(--sb) + 18px) 20px 130px">
      <h1>{t('moments.title')}</h1>
      <p className="mu" style={{ marginTop: 6 }}>{t('moments.tagline')}</p>
      <button type="button" className="bt bc" style={{ marginTop: 18 }} data-testid="moments.take" onClick={() => navigate('/moments/new', { state: { from: '/moments' } })}>
        <I.cam />
        {t('moments.take')}
      </button>

      {!!data?.length && (
        <button type="button" className="cd rw" style={{ marginTop: 14, width: '100%' }} data-testid="moments.throwback"
          onClick={() => (data.length === 1 ? navigate(`/play?g=${data[0].id}`) : setChoosing(true))}>
          <span className="tl bloom"><I.dice /></span>
          <span className="g">
            <b>{t('play.title')}</b>
            <span className="mu sm" style={{ display: 'block' }}>{t('play.how')}</span>
          </span>
          <I.go />
        </button>
      )}
      {choosing && (
        <Sheet title={t('play.title')} onClose={() => setChoosing(false)}>
          <div>
            {data?.map((yard) => (
              <button key={yard.id} type="button" className="li" onClick={() => navigate(`/play?g=${yard.id}`)}>
                <span className="g"><b>{yard.name}</b></span>
                <span className="go"><I.go /></span>
              </button>
            ))}
          </div>
        </Sheet>
      )}

      {!data && <div className="skel" style={{ marginTop: 24, height: 260 }} />}

      {fresh.length > 0 && <div className="sec"><h2>{t('moments.for_you')}</h2></div>}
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

      {recent.length > 0 && (
        <>
          <div className="sec"><h2>{t('moments.recent')}</h2></div>
          <div className="moments-feed">
            {recent.slice(0, shown).map(({ moment, yard }) => (
              <MomentEntry key={`${yard.id} ${moment.id}`} moment={moment} group={yard.id} name={yard.name} changed={reload} meta={<>{yard.name} · {ago(moment.at, now)}</>} />
            ))}
          </div>
          {recent.length > shown && <Button variant="quiet" onClick={() => setShown(shown + STEP)}>{t('journal.earlier')}</Button>}
        </>
      )}
    </Scr>
  )
}
