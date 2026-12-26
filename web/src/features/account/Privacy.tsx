/** /privacy: what is kept, for how long, and who sees it. Open without signing in.
 *  The times here are the ones the clean-up jobs use. */
import { useAuth } from '../../auth'
import { useT } from '../../i18n'
import { Header } from '../../ui'

export function Privacy() {
  const t = useT()
  const { me } = useAuth()
  return (
    <>
      <Header title={t('account.privacy')} back={me ? '/settings' : '/'} />
      {['photos', 'kept', 'ai', 'more'].map((part) => (
        <p key={part} className="card">
          {t(`account.p_${part}`)}
        </p>
      ))}
    </>
  )
}
