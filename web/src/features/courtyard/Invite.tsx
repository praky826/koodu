/** /g/:id/invite: a link, sent the way people already talk. Koodu sends nothing itself. */
import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { api, type ApiError, type GroupWithMembers } from '../../api'
import { useMe } from '../../auth'
import { useT } from '../../i18n'
import { useLoad } from '../../live'
import { Pictured } from '../../screens/Pictured'
import { Button, Sheet, toast } from '../../ui'
import { I } from '../../ui/icons'
import { Foot, Hd, Scr, Wait } from '../../ui/screen'
import { useYardTime, YardBand } from '../../ui/Yard'
import { usePlants } from '../plant/store'
import { Steps } from './Steps'
import './new.css'

export function Invite() {
  const t = useT()
  const navigate = useNavigate()
  const demo = useMe().is_demo
  const { id = '' } = useParams()
  const fresh = useSearchParams()[0].has('new')
  const load = useLoad<GroupWithMembers>(`/groups/${id}`)
  const group = load.data
  const plant = usePlants()?.find((p) => p.group_id === id)
  const mood = useYardTime()
  const [url, setUrl] = useState('')
  const [failed, setFailed] = useState('')
  /** Copying did not work: the address is shown, to be copied by hand. */
  const [bare, setBare] = useState(false)
  const [asking, setAsking] = useState(false)
  const make = useCallback(() => {
    let gone = false
    setFailed('')
    api<{ url: string }>('POST', `/groups/${id}/invites`).then(
      (made) => gone || setUrl(made.url),
      (problem: ApiError) => gone || setFailed(problem.messageKey),
    )
    return () => {
      gone = true
    }
  }, [id])
  useEffect(make, [make])
  // A new courtyard is made by now, so Back leads into it.
  const home = () => navigate(`/g/${id}`, { replace: true })
  const back = fresh ? home : `/g/${id}/people`
  if (!group)
    return (
      <>
        <Hd title={t('courtyard.invite')} back={back} />
        <Scr><Wait load={load} heights={[240, 92]} /></Scr>
      </>
    )
  const words = t('courtyard.invite_words', { group: group.name })
  const copy = () => navigator.clipboard.writeText(url).then(() => toast(t('ui.people.copied')), () => { setBare(true); toast(t('courtyard.copy_self')) })
  const done = <Button variant={demo ? 'ghost' : 'quiet'} data-testid="invite.done" onClick={home}>{t(fresh ? 'courtyard.to_courtyard' : 'ui.common.done')}</Button>
  return (
    <>
      <Pictured sheet={false} lap={demo ? 0 : 28} most={(page) => (page < 700 ? 180 : 240)} least={150} keep={demo ? 0 : 170} back={back} small={fresh ? <Steps n={4} /> : undefined}
        picture={(height) => <YardBand className="entry-band" height={height} tall={height < 220 ? 96 : 118} at={height < 220 || (plant?.day ?? 1) > 6 ? '84%' : '50%'} low={demo ? 8 : 32} mood={mood} plant={plant ?? { species: group.species, day: 1 }} board={group.name} />}>
        {!demo && <p className="invite-words">{words}</p>}
        <h1>{t('courtyard.invite_title', { group: group.name })}</h1>
        <p style={{ marginTop: 8 }}>{t('ui.people.anyone', { group: group.name })}</p>
        {demo ? (
          // A demo's link opens nowhere else, so it is not offered for sending.
          <div className="cd st" style={{ marginTop: 20 }} data-testid="invite.demo">
            <p>{t('courtyard.demo_link')}</p>
            <Button onClick={() => setAsking(true)}>{t('courtyard.demo_own')}</Button>
          </div>
        ) : failed ? (
          <div className="st" role="alert" style={{ marginTop: 20 }}>
            <p className="error">{t(failed)}</p>
            <Button variant="ghost" onClick={make}>{t('quest.again')}</Button>
          </div>
        ) : (
          <>
            <div className="st" style={{ marginTop: 20 }}>
              {'share' in navigator && (
                <Button variant="ghost" disabled={!url} onClick={() => void navigator.share({ text: words, url }).catch(() => {})}>
                  <I.send />{t('courtyard.by_share')}
                </Button>
              )}
              <Button variant="quiet" disabled={!url} data-testid="invite.copy" onClick={() => void copy()}><I.link />{t('courtyard.by_copy')}</Button>
            </div>
            {url && (
              <div className={bare ? '' : 'sr'} style={{ marginTop: 12 }}>
                <input type="text" readOnly value={url} tabIndex={bare ? 0 : -1} aria-label={t('core.invite')} data-testid="core.invite-url" onFocus={(event) => event.target.select()} />
              </div>
            )}
          </>
        )}
      </Pictured>
      <Foot more={!demo && done}>
        {demo ? done : (
          <Button disabled={!url} data-testid="invite.whatsapp" onClick={() => window.open(`https://wa.me/?text=${encodeURIComponent(`${words} ${url}`)}`, '_blank', 'noopener')}>
            <I.chat />{t('courtyard.by_whatsapp')}
          </Button>
        )}
      </Foot>
      {asking && (
        <Sheet title={t('courtyard.demo_own')} onClose={() => setAsking(false)}
          foot={<Button data-testid="invite.own" onClick={() => void api('POST', '/auth/signout').then(() => navigate('/?account=create'), (problem: ApiError) => toast(t(problem.messageKey)))}>{t('core.signout')}</Button>}
          more={<Button variant="quiet" onClick={() => setAsking(false)}>{t('core.close')}</Button>}>
          <p>{t('courtyard.demo_link')}</p>
        </Sheet>
      )}
    </>
  )
}
