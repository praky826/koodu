/** The one card under the four boxes: photos waiting for this person, otherwise today's quest,
 *  and a single line once that is done or left. Only this person's own state decides it. */
import { useLayoutEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { useT } from '../../i18n'
import { useLoad } from '../../live'
import { I } from '../../ui/icons'
import { calmNow } from '../../ui/motion'
import type { Moment } from '../moments/types'
import { BLURRED, Once, usePeeks } from '../photos/Pile'
import { QuestCard, type Today as Quest } from '../quest/quest'

export function Today({ group, name, quest }: { group: string; name: string; quest: Quest }) {
  const t = useT()
  const navigate = useNavigate()
  const { data: scenes } = useLoad<Moment[]>(`/groups/${group}/moments`, ['plant'])
  const { counts, open } = usePeeks([group])
  const fresh = scenes?.filter((one) => one.new) ?? []
  const peeks = counts?.[group] ?? 0
  const ready = !!scenes && !!counts
  const state = quest.quest?.state
  const shows = !ready ? 'wait' : fresh.length ? 'scenes' : peeks ? 'peeks' : `quest-${state}`

  // Going from one thing to the next, the card changes its height instead of jumping.
  const box = useRef<HTMLDivElement>(null)
  const last = useRef<{ shows: string; height: number }>(undefined)
  useLayoutEffect(() => {
    const height = box.current!.offsetHeight
    const before = last.current
    last.current = { shows, height }
    if (!before || before.shows === shows || before.height === height || calmNow()) return
    box.current!.animate(
      [{ height: `${before.height}px`, overflow: 'clip' }, { height: `${height}px`, overflow: 'clip' }],
      { duration: 420, easing: 'cubic-bezier(.2, .8, .2, 1)' },
    )
  })

  const photos = (n: number, pictures: string[], once: boolean) => (
    <div className="today glow bloom">
      <button type="button" className="today-open" data-testid="today.photos"
        aria-label={once ? undefined : n === 1 ? t('moments.open_one', { group: name }) : t('moments.open', { n, group: name })}
        onClick={() => (once ? void open(group) : navigate(`/moments/g/${group}`))}>
        <span className="today-fan" aria-hidden="true">
          {pictures.slice(0, 3).reverse().map((src) => <span key={src}><img src={src} alt="" className={once ? 'lk' : undefined} /></span>)}
        </span>
        <span className="g">
          <span className="mu sm">{t('courtyard.today')}</span>
          <b className="today-title">{once ? (n === 1 ? t('photos.new_one') : t('photos.new', { n })) : n === 1 ? t('courtyard.line_moment') : t('courtyard.line_moments', { n })}</b>
          {once ? <Once /> : <span className="mu sm">{t('ui.group.pile_tap')}</span>}
        </span>
        <I.go />
      </button>
      {(state === 'open' || state === 'doing') && (
        <button type="button" className="today-next" data-testid="today.quest" onClick={() => navigate(`/quest/${group}`)}>
          <I.leaf />{t('quest.title')}
        </button>
      )}
    </div>
  )
  return (
    <div ref={box} className="today-box" data-testid="courtyard.today" data-shows={shows}>
      {!ready ? <div className="skel" aria-busy="true" />
        : fresh.length ? photos(fresh.length, fresh.map((one) => one.image_url), false)
        : peeks ? photos(peeks, BLURRED, true)
        : <QuestCard groupId={group} today={quest} />}
    </div>
  )
}
