/** /quest/:g : today's quest in full, and its end. Only your own doing of it is ever shown. */
import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import type { RouteDef } from '../../features'
import { useT } from '../../i18n'
import { Button } from '../../ui'
import { I } from '../../ui/icons'
import { Mini } from '../../ui/plant/stage'
import { Foot, Hd, Sample, Scr, useNewHeading, Wait } from '../../ui/screen'
import { Words } from '../../ui/Words'
import { useYardTime, YardBand } from '../../ui/Yard'
import { usePlants } from '../plant/store'
import { ICON, Minutes, Tell, useGo, useQuest, type Quest } from './quest'
import './quest.css'

const Steps = ({ quest }: { quest: Quest }) => (
  <ol className="quest-path">
    {quest.steps.map((step, i) => (
      <li key={i}>
        <span className="step-n" aria-hidden="true">{i + 1}</span>
        <span className="g" lang={quest.lang} dir="auto">{step}</span>
      </li>
    ))}
  </ol>
)

function QuestPage() {
  const t = useT()
  const navigate = useNavigate()
  const { g = '' } = useParams()
  const today = useQuest(g)
  const { quest, move, busy } = today
  const plant = usePlants()?.find((p) => p.group_id === g)
  const mood = useYardTime()
  const { go, sheet } = useGo(g)
  const [just, setJust] = useState(false)
  const home = `/g/${g}`
  const finished = quest?.state === 'done'
  const heading = useNewHeading(finished)
  const head = <Hd title={t('quest.title')} back={home} />

  if (!quest) return <>{head}<Scr pad="12px 20px 24px"><Wait load={today} heights={[300, 150]} /></Scr></>
  const done = async () => {
    if (await move('done')) setJust(true)
  }
  const act = async () => {
    if (quest.state !== 'doing') await move('start')
    go(quest.action)
  }

  if (finished)
    return (
      <>
        {head}
        <Scr key="end" pad="12px 20px 24px">
          <div className="quest-end">
            <span className={`quest-tick ${just ? 'just' : ''}`} aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 12.500l4.500 4.500L19 7.500" /></svg></span>
            <h1 ref={heading} tabIndex={-1}>{t('courtyard.said_quest')}</h1>
            <p lang={quest.lang} dir="auto">{quest.title}</p>
            {plant && <YardBand height={208} mood={mood}><span className="stand"><Mini plant={plant} w="100%" h="100%" bare /></span></YardBand>}
          </div>
          <details className="list drawer" style={{ marginTop: 20 }}>
            <summary className="li"><b className="g">{t('quest.steps')}</b></summary>
            <div style={{ padding: '16px 0' }}><Steps quest={quest} /></div>
          </details>
        </Scr>
        <Foot more={<Tell groupId={g} quest={quest.id} />}>
          <Button data-testid="quest.home" onClick={() => navigate(home, just ? { replace: true, state: { contact: 'quest' } } : undefined)}>{t('quest.see_plant')}</Button>
        </Foot>
      </>
    )

  const Icon = ICON[quest.action]
  const opens = quest.action !== 'done'
  const skip = quest.state !== 'skipped' && (
    <Button variant="quiet" disabled={busy} onClick={() => void move('skip').then((ok) => ok && navigate(home))}>{t('quest.skip')}</Button>
  )
  return (
    <>
      {head}
      <Scr pad="12px 20px 24px">
        <div className="cd quest-top">
          <div className="quest-what">
            <span className="tl round"><Icon /></span>
            <div className="chips g">
              <span className="chip"><Minutes n={quest.minutes} /></span>
              <Sample source={quest.source}>{t('quest.sample')}</Sample>
            </div>
          </div>
          <h1 lang={quest.lang} dir="auto">{quest.title}</h1>
          <Words kind="quest" id={`${quest.id}~all`} text={quest.body} lang={quest.lang} />
        </div>
        <div className="sec"><h2>{t('quest.steps')}</h2></div>
        <Steps quest={quest} />
        {quest.why && (
          <p className="sm" style={{ marginTop: 28 }}>
            <b style={{ color: 'var(--ink)' }}>{t('quest.why')}: </b>
            <span lang={quest.lang}>{quest.why}</span>
          </p>
        )}
        <p className="sm" style={{ marginTop: 8 }}>{t('quest.only_you')}</p>
      </Scr>
      {opens ? (
        <Foot more={<div className="pair"><Button variant="ghost" data-testid="quest.done" disabled={busy} onClick={() => void done()}><I.chk />{t(quest.action === 'memory' ? 'quest.did_talk' : 'quest.did')}</Button>{skip}</div>}>
          <Button variant={quest.action === 'call' ? 'call' : 'primary'} disabled={busy} onClick={() => void act()}><Icon />{t(quest.action === 'moment' ? 'courtyard.do_moment' : `quest.go_${quest.action}`)}</Button>
        </Foot>
      ) : (
        <Foot more={skip}>
          <Button data-testid="quest.done" disabled={busy} onClick={() => void done()}><I.chk />{t('quest.did')}</Button>
        </Foot>
      )}
      {sheet}
    </>
  )
}

export const routes: RouteDef[] = [{ path: '/quest/:g', Component: QuestPage }]
