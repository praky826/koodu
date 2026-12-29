/** For whoever does not know how to begin: two photos to tell them about, and a question. */
import { useT } from '../../i18n'
import { useLoad } from '../../live'
import { AskAbout } from '../elder/AskAbout'
import type { Moment } from '../moments/types'
import { useQuestion } from './question'

/** `not`: a person whose own photos are no news to them. `elder`: a grandparent's name, for a
 *  question about the first photo too. `title`: a story of theirs to ask about
 *  instead; undefined while it is looked for. */
export function Tell({ group, not, elder, title }: { group?: string; not?: string; elder?: string; title?: string | null }) {
  return group ? <Photos group={group} not={not} elder={elder} title={title} /> : title !== undefined && <Ask title={title} />
}

function Photos({ group, not, elder, title }: { group: string; not?: string; elder?: string; title?: string | null }) {
  const t = useT()
  const { data: photos } = useLoad<Moment[]>(`/groups/${group}/moments`)
  const tell = photos?.filter((one) => one.caption && one.from.id !== not).slice(0, 2) ?? []
  return (
    <>
      {tell.length > 0 && (
        <section>
          <h3>{t('calls.tell')}</h3>
          {tell.map((one) => (
            <div key={one.id} className="rw ring-tell">
              <img src={one.image_url} alt="" />
              <span className="g"><b>{one.mine ? t('ui.common.you') : one.from.name}</b><span className="mu sm" lang={one.lang} dir="auto">{one.caption}</span></span>
            </div>
          ))}
        </section>
      )}
      {(elder || title !== undefined) && (
        <Ask title={title} elder={!!elder}>
          {elder && tell[0] && <AskAbout group={group} moment={tell[0].id} name={elder} open bare />}
        </Ask>
      )}
    </>
  )
}

export function Ask({ title = null, elder, children }: { title?: string | null; elder?: boolean; children?: React.ReactNode }) {
  const t = useT()
  const question = useQuestion(elder)
  return (
    <section data-testid="calls.ask">
      <h3>{t('calls.ask')}</h3>
      <p className="lead">{title ? t('ui.call.ask_about', { title }) : t(question)}</p>
      {children}
    </section>
  )
}
