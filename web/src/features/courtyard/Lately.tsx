/** What was shared here lately. Names appear only on what a person shared themselves. */
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useMe } from '../../auth'
import { getLang, useT } from '../../i18n'
import { useLoad, useSync } from '../../live'
import { Button } from '../../ui'
import { I } from '../../ui/icons'

type Kind = 'moment' | 'memory' | 'game' | 'quest' | 'call' | 'stage' | 'bloom' | 'elder_note' | 'plant' | 'played' | 'topic'
type Item = { id: string; kind: Kind; ref_id: string | null; at: string; title: string; lang: string; name: string | null; mine: boolean }
const ICON: Record<Kind, (typeof I)[keyof typeof I]> = {
  moment: I.cam, memory: I.book, game: I.pic, quest: I.chk, call: I.vid, stage: I.pot, bloom: I.leaf, elder_note: I.call, plant: I.leaf, played: I.dice, topic: I.chat,
}
const DAY = 24 * 60 * 60 * 1000

export function Lately({ groupId }: { groupId: string }) {
  const t = useT()
  const navigate = useNavigate()
  const me = useMe()
  const [all, setAll] = useState(false)
  const now = useSync()?.world.now
  const { data } = useLoad<Item[]>(`/groups/${groupId}/timeline`, ['plant', 'elder', 'call_end'])

  const day = (at: string) => {
    const on = (ms: number) => new Date(ms).toLocaleDateString('en-CA', { timeZone: me.tz })
    const today = new Date(now ?? Date.now()).getTime()
    const then = new Date(at).getTime()
    if (on(then) === on(today)) return t('courtyard.today')
    if (on(then) === on(today - DAY)) return t('courtyard.yesterday')
    const lang = getLang() === 'od' ? 'or' : getLang()
    return new Date(at).toLocaleDateString(`${lang}-IN`, { day: 'numeric', month: 'long', timeZone: me.tz })
  }
  const to = (item: Item) => {
    if (item.kind === 'moment') return `/moments/g/${groupId}?at=${item.ref_id}`
    if (item.kind === 'memory') return `/memories/${item.ref_id}`
    if (item.kind === 'game') return `/play/${item.ref_id}`
    if (item.kind === 'topic') return `/topics/${item.ref_id}`
    if (item.kind === 'played') return `/play?g=${groupId}`
    if (item.kind === 'plant') return `/g/${groupId}/plant`
    if (item.kind === 'elder_note') return `/g/${groupId}/ajji`
  }

  if (!data) return <div className="skel" style={{ minHeight: 160 }} aria-busy="true" />
  if (!data.length)
    return (
      <div className="cd empty">
        <I.leaf />
        <p style={{ marginBottom: 16 }}>{t('courtyard.empty_recent')}</p>
        <Button variant="ghost" onClick={() => navigate(`/moments/new?g=${groupId}`)}>{t('courtyard.first_moment')}</Button>
      </div>
    )
  const photos = data.filter((item) => item.kind === 'moment').slice(0, 6)
  return (
    <>
      {photos.length > 0 && (
        <div className="court-strip">
          {photos.map((item) => (
            <button key={item.id} type="button" onClick={() => navigate(to(item)!)}>
              <img src={`/api/moments/${item.ref_id}/image`} alt={item.title} loading="lazy" />
              <span dir="auto">{item.mine ? t('ui.common.you') : item.name}</span>
            </button>
          ))}
        </div>
      )}
      <ul className="court-list">
        {data.slice(0, all ? 20 : 4).map((item) => {
          const Icon = ICON[item.kind]
          const path = to(item)
          const words = t(`courtyard.t_${item.kind}${item.mine ? '_mine' : ''}`, { name: item.name ?? '' })
          const body = (
            <>
              <span className="tl" style={{ width: 44, height: 44, borderRadius: 14 }}><Icon /></span>
              <span className="g">
                <b>{words}</b>
                <span className="mu sm" dir="auto">
                  {item.title && <span lang={item.lang}>{item.title}. </span>}
                  {day(item.at)}
                </span>
              </span>
              {path && <span className="go"><I.go /></span>}
            </>
          )
          return (
            <li key={item.id}>
              {path ? (
                <button type="button" className="li" onClick={() => navigate(path)}>{body}</button>
              ) : (
                <div className="li">{body}</div>
              )}
            </li>
          )
        })}
      </ul>
      {data.length > 4 && <Button variant="quiet" aria-expanded={all} onClick={() => setAll(!all)}>{t(all ? 'courtyard.see_less' : 'courtyard.see_moments')}</Button>}
    </>
  )
}
