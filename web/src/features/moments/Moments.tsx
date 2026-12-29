/** The Scenes tab: take one, open the new ones, the guessing game, then the recent ones and
 *  the older ones by month. */
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useMe } from '../../auth'
import { getLang, useT } from '../../i18n'
import { useLoad, useSync } from '../../live'
import { Button, Sheet } from '../../ui'
import { I } from '../../ui/icons'
import { Scr, Top } from '../../ui/screen'
import { MomentEntry } from '../journal/Feed'
import { BLURRED, Once, usePeeks } from '../photos/Pile'
import { ago, type Courtyard } from './types'

/** How many are shown large before the rest go under their months. */
const RECENT = 4

export function Moments() {
  const t = useT()
  const navigate = useNavigate()
  const now = useSync()?.world.now
  const { tz } = useMe()
  const [choosing, setChoosing] = useState(false)
  const { data, reload } = useLoad<Courtyard[]>('/moments', ['plant'])
  const open = (group: string, at?: string) =>
    navigate(`/moments/g/${group}${at ? `?at=${at}` : ''}`, { state: { from: '/moments' } })
  const ids = useMemo(() => data?.map((yard) => yard.id), [data])
  const { counts: peeks, open: openPeeks } = usePeeks(ids)
  const fresh = data?.filter((yard) => yard.new) ?? []
  const once = data?.filter((yard) => peeks?.[yard.id]) ?? []
  const full = data?.filter((yard) => yard.items.length) ?? []
  // Every courtyard's together, newest first. One sent to several shows once.
  const listed = new Set<string>()
  const recent = full
    .flatMap((yard) => yard.items.map((moment) => ({ moment, yard })))
    .sort((a, b) => b.moment.at.localeCompare(a.moment.at))
    .filter(({ moment }) => !listed.has(moment.id) && listed.add(moment.id))

  const locale = `${getLang() === 'od' ? 'or' : getLang()}-IN`
  const months = new Map<string, typeof recent>()
  for (const one of recent.slice(RECENT)) {
    const month = new Date(one.moment.at).toLocaleDateString(locale, { month: 'long', year: 'numeric', timeZone: tz })
    months.set(month, [...(months.get(month) ?? []), one])
  }

  return (
    <Scr top={0} pad="var(--sb) 20px 130px">
      <Top title={t('moments.title')} />
      <p className="mu">{t('moments.tagline')}</p>
      <button type="button" className="bt bc glow warm" style={{ marginTop: 16 }} data-testid="moments.take" onClick={() => navigate('/moments/new', { state: { from: '/moments' } })}>
        <I.cam />
        {t('moments.take')}
      </button>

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

      {fresh.length + once.length > 0 && <div className="sec"><h2>{t('moments.for_you')}</h2></div>}
      {fresh.length + once.length > 0 && (
        <div className="moments-piles">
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
          {once.map((yard) => (
            <div key={`once ${yard.id}`}>
              <button type="button" className="pile" data-testid="photos.pile"
                aria-label={`${yard.name}: ${peeks![yard.id] === 1 ? t('ui.group.pile_open_one') : t('ui.group.pile_open', { n: peeks![yard.id] })}. ${t('photos.once')}`}
                onClick={() => void openPeeks(yard.id)}>
                {BLURRED.map((picture) => <span key={picture}><img className="full lk" src={picture} alt="" /><span className="shade" /></span>)}
                <em className="moments-count">{peeks![yard.id] === 1 ? t('photos.new_one') : t('photos.new', { n: peeks![yard.id] })}<Once /></em>
              </button>
              <p className="ct"><b style={{ color: 'var(--ink)' }}>{yard.name}</b></p>
            </div>
          ))}
        </div>
      )}

      {!!data?.length && (
        <button type="button" className="cd rw keep" style={{ marginTop: 22, width: '100%' }} data-testid="moments.throwback"
          onClick={() => (data.length === 1 ? navigate(`/play?g=${data[0].id}`) : setChoosing(true))}>
          <span className="tl bloom"><I.dice /></span>
          <span className="g">
            <b>{t('play.title')}</b>
            <span className="mu sm" style={{ display: 'block' }}>{t('play.how')}</span>
          </span>
          <I.go />
        </button>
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
            {recent.slice(0, RECENT).map(({ moment, yard }) => (
              <MomentEntry key={`${yard.id} ${moment.id}`} moment={moment} group={yard.id} name={yard.name} changed={reload} meta={<>{yard.name} · {ago(moment.at, now)}</>} />
            ))}
          </div>
          {[...months].map(([month, list]) => (
            <section key={month} data-testid="moments.month" aria-label={month}>
              <div className="sec"><h2>{month}</h2></div>
              <div className="moments-month">
                {list.map(({ moment, yard }) => (
                  <button key={moment.id} type="button" aria-label={t('moments.photo_from', { name: moment.from.name, when: ago(moment.at, now) })} onClick={() => open(yard.id, moment.id)}>
                    <img src={moment.image_url} alt="" loading="lazy" onError={(e) => (e.currentTarget.hidden = true)} />
                  </button>
                ))}
              </div>
            </section>
          ))}
        </>
      )}
    </Scr>
  )
}
