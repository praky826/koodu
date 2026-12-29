/** /privacy: what is kept, for how long, and who sees it. Open without signing in.
 *  The times here are the ones the clean-up jobs use. */
import { useAuth } from '../../auth'
import { useT } from '../../i18n'
import { Hd, Scr } from '../../ui/screen'
import { Agree } from '../ask/Agree'
import '../ask/ask.css'

export function Privacy() {
  const t = useT()
  const { me } = useAuth()
  return (
    <>
      <Hd title={t('account.privacy')} back={me ? '/settings' : '/'} />
      <Scr pad="6px 20px 40px">
        {['account.p_photos', 'ui.privacy.moments', 'account.p_kept', 'account.p_ai', 'ui.privacy.ai', 'ask.privacy', 'calls.privacy', 'account.p_more'].map((part) => (
          <p key={part} style={{ color: 'var(--ink)', padding: '14px 0', borderBottom: '1px solid var(--line)' }}>
            {t(part)}
          </p>
        ))}
        {me && <Agree always />}
      </Scr>
    </>
  )
}
