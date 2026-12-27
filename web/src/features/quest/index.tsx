/** /quest/:g : today's quest in full. Only your own doing of it is ever shown. */
import { useNavigate, useParams } from 'react-router-dom'
import type { RouteDef } from '../../features'
import { useT } from '../../i18n'
import { Button } from '../../ui'
import { I } from '../../ui/icons'
import { Foot, Hd, Sample, Scr } from '../../ui/screen'
import { Words } from '../../ui/Words'
import { ICON, Minutes, useGo, useQuest } from './quest'

function QuestPage() {
  const t = useT()
  const navigate = useNavigate()
  const { g = '' } = useParams()
  const { quest, error, move, busy } = useQuest(g)
  const go = useGo(g)
  const home = `/g/${g}`
  const head = <Hd title={t('quest.title')} back={home} />

  if (error) return <Hd title={t(error.messageKey)} back="/" />
  if (!quest)
    return (
      <>
        {head}
        <Scr><div className="skel" style={{ minHeight: 320 }} aria-busy="true" /></Scr>
      </>
    )
  const done = async () => {
    if (await move('done')) navigate(home, { replace: true, state: { contact: 'quest' } })
  }
  const act = async () => {
    if (quest.state !== 'doing') await move('start')
    go(quest.action)
  }
  const finished = quest.state === 'done'
  const Icon = ICON[quest.action]
  const opens = quest.action !== 'done'

  return (
    <>
      {head}
      <Scr pad="4px 20px 210px">
        <div className="chips" style={{ marginBottom: 14 }}>
          <span className="chip"><Minutes n={quest.minutes} /></span>
          <Sample source={quest.source}>{t('quest.sample')}</Sample>
        </div>
        <h1 lang={quest.lang} dir="auto">{quest.title}</h1>
        <Words kind="quest" id={`${quest.id}~all`} text={quest.body} lang={quest.lang} style={{ marginTop: 10, fontSize: 20 }} />
        <h2 style={{ margin: '20px 0 10px' }}>{t('quest.steps')}</h2>
        <ol className="st" style={{ listStyle: 'none', padding: 0 }}>
          {quest.steps.map((step, i) => (
            <li key={i} className="cd rw">
              <span className="tl" style={{ width: 40, height: 40, borderRadius: 12, fontWeight: 700 }} aria-hidden="true">{i + 1}</span>
              <span className="g" lang={quest.lang} dir="auto">{step}</span>
            </li>
          ))}
        </ol>
        {quest.why && (
          <p style={{ marginTop: 20 }}>
            <b style={{ color: 'var(--ink)' }}>{t('quest.why')}: </b>
            {quest.why}
          </p>
        )}
        <p className="sm" style={{ marginTop: 12 }}>{t('quest.only_you')}</p>
      </Scr>
      <Foot>
        {finished ? (
          <>
            <p className="ct" style={{ color: 'var(--sprout)', fontWeight: 600, marginBottom: 10 }}>{t('quest.done')}</p>
            <Button onClick={() => navigate(home)}>{t('ui.common.continue')}</Button>
          </>
        ) : opens ? (
          <>
            <Button disabled={busy} onClick={() => void act()}><Icon />{t(`quest.go_${quest.action}`)}</Button>
            <Button variant="quiet" data-testid="quest.done" disabled={busy} onClick={() => void done()}>{t('quest.did')}</Button>
          </>
        ) : (
          <>
            <Button data-testid="quest.done" disabled={busy} onClick={() => void done()}><I.chk />{t('quest.did')}</Button>
            {quest.state !== 'skipped' && (
              <Button variant="quiet" disabled={busy} onClick={() => void move('skip').then((ok) => ok && navigate(home))}>
                {t('quest.skip')}
              </Button>
            )}
          </>
        )}
      </Foot>
    </>
  )
}

export const routes: RouteDef[] = [{ path: '/quest/:g', Component: QuestPage }]
