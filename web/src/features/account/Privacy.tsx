/** /privacy: what is kept, for how long, and who sees it. Open without signing in.
 *  The times here are the ones the clean-up jobs use. */
import { useAuth } from '../../auth'
import { useT } from '../../i18n'
import { Aloud } from '../../ui/Aloud'
import { I } from '../../ui/icons'
import { Hd, Scr } from '../../ui/screen'

const PARTS = [
  { icon: I.lock, title: 'you.privacy', said: ['account.p_more'] },
  { icon: I.pic, title: 'moments.title', said: ['account.p_photos'] },
  { icon: I.users, title: 'memories.seen_by', said: ['ui.privacy.moments'] },
  { icon: I.save, title: 'account.h_kept', said: ['account.p_kept'] },
  { icon: I.info, title: 'account.h_ai', said: ['account.p_ai', 'ui.privacy.ai'] },
]

export function Privacy() {
  const t = useT()
  const { me } = useAuth()
  return (
    <>
      <Hd title={t('account.privacy')} back={me ? '/profile' : '/'} />
      <Scr pad="8px 20px 40px">
        <Aloud text={PARTS.flatMap((part) => [`${t(part.title)}.`, ...part.said.map((key) => t(key))]).join(' ')} />
        <div className="reading">
          {PARTS.map(({ icon: Icon, title, said }) => (
            <section key={title} className="cd">
              <div className="rw"><span className="tl"><Icon /></span><h2 className="g">{t(title)}</h2></div>
              {said.map((key) => <p key={key} className="read">{t(key)}</p>)}
            </section>
          ))}
        </div>
      </Scr>
    </>
  )
}
