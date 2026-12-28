/** /quest/:g : today's quest in full. Only your own doing of it is ever shown. */
import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import type { RouteDef } from '../../features'
import { useT } from '../../i18n'
import { Button } from '../../ui'
import { I } from '../../ui/icons'
import { Foot, Hd, Sample, Scr } from '../../ui/screen'
import { Words } from '../../ui/Words'
import { ICON, Minutes, Tell, useGo, useQuest } from './quest'

function QuestPage() {
  const t = useT()
  const navigate = useNavigate()
  const { g = '' } = useParams()
  const { quest, error, move, busy } = useQuest(g)
  const go = useGo(g)
  const [just, setJust] = useState(false)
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
    if (await move('done')) setJust(true)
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
        <Words kind="quest" id={`${quest.id}~all`} text={quest.body} lang={quest.lang} style={{ marginTop: 10 }} />
        <h2 style={{ margin: '20px 0 10px' }}>{t('quest.steps')}</h2>
        <ol className="st" style={{ listStyle: 'none', padding: 0 }}>
          {quest.steps.map((step, i) => (
            <li key={i} className="rw">
              <span className="step-n" aria-hidden="true">{i + 1}</span>
              <span className="g" lang={quest.lang} dir="auto">{step}</span>
            </li>
          ))}
        </ol>
        {quest.why && (
          <p style={{ marginTop: 20 }}>
            <b style={{ color: 'var(--ink)' }}>{t('quest.why')}: </b>
            <span lang={quest.lang}>{quest.why}</span>
          </p>
        )}
        {!finished && <p className="sm" style={{ marginTop: 12 }}>{t('quest.only_you')}</p>}
      </Scr>
      <Foot>
        {finished ? (
          <>
            <p className="ct" role="status" style={{ color: 'var(--sprout)' }}>{t('quest.done')}</p>
            <div className="ct" style={{ marginBottom: 8 }}><Tell groupId={g} quest={quest.id} /></div>
            <Button data-testid="quest.home" onClick={() => navigate(home, just ? { replace: true, state: { contact: 'quest' } } : undefined)}>{t('quest.see_plant')}</Button>
          </>
        ) : opens ? (
          <>
            <Button disabled={busy} onClick={() => void act()}><Icon />{t(`quest.go_${quest.action}`)}</Button>
            <Button variant="quiet" data-testid="quest.done" disabled={busy} onClick={() => void done()}>{t(quest.action === 'memory' ? 'quest.did_talk' : 'quest.did')}</Button>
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
