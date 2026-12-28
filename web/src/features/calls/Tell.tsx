/** For whoever does not know how to begin: two photos to talk about, or else a question. */
import { useT } from '../../i18n'
import { useLoad, useSync } from '../../live'
import { AskAbout } from '../elder/AskAbout'
import type { Moment } from '../moments/types'

const ASK = [0, 1, 2, 3, 4, 5, 6]
const ASK_ANYONE = [0, 2, 5, 6]
const DAY_MS = 24 * 60 * 60 * 1000

/** `not`: a person whose own photos are no news to them. `elder`: a grandparent's name, for a
 *  question to ask about the first photo. */
export function Tell({ group, not, elder }: { group: string; not?: string; elder?: string }) {
  const t = useT()
  const now = useSync()?.world.now
  const { data: photos } = useLoad<Moment[]>(`/groups/${group}/moments`)
  if (!photos) return null
  const tell = photos.filter((one) => one.caption && one.from.id !== not).slice(0, 2)
  if (!tell.length) {
    const ask = not ? ASK_ANYONE : ASK
    const today = Math.floor(new Date(now ?? Date.now()).getTime() / DAY_MS)
    return (
      <section data-testid="calls.ask">
        <h3 style={{ marginBottom: 6 }}>{t('calls.ask')}</h3>
        <p style={{ color: 'var(--ink)', fontSize: '1.1875rem' }}>{t(`calls.ask_${ask[today % ask.length]}`)}</p>
      </section>
    )
  }
  return (
    <section>
      <h3 style={{ marginBottom: 8 }}>{t('calls.tell')}</h3>
      {tell.map((one) => (
        <div key={one.id} className="rw ring-tell">
          <img src={one.image_url} alt="" />
          <span className="g"><b>{one.mine ? t('ui.common.you') : one.from.name}</b><span className="mu sm" lang={one.lang} dir="auto">{one.caption}</span></span>
        </div>
      ))}
      {elder && <AskAbout group={group} moment={tell[0]!.id} name={elder} open />}
    </section>
  )
}
