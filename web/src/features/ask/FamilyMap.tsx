/** Who and what the echoes speak of, and how they are linked. Tap one to put it in the middle. */
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../../api'
import { useAuth } from '../../auth'
import { useT } from '../../i18n'
import { useLoad } from '../../live'
import { Button, toast } from '../../ui'
import { I } from '../../ui/icons'
import { Hd, Li, Sample, Scr } from '../../ui/screen'
import { KINDS, useCourtyard, useLabel, type Entity, type Kind, type MapData } from './data'
import { Courtyards, Face } from './parts'

const AROUND = 6

export function FamilyMap() {
  const t = useT()
  const { groups, g, choose } = useCourtyard()
  return (
    <>
      <Hd title={t('ask.map')} back="/memories" />
      <Scr pad="6px 20px 60px" style={{ '--col': '760px' } as React.CSSProperties}>
        <p className="mu">{t('ask.map_text')}</p>
        <Courtyards groups={groups} g={g} choose={choose} />
        {g && <Whole key={g} g={g} />}
      </Scr>
    </>
  )
}

function Whole({ g }: { g: string }) {
  const t = useT()
  const label = useLabel()
  const navigate = useNavigate()
  const { me } = useAuth()
  const { data, reload } = useLoad<MapData>(`/groups/${g}/map`, ['plant'])
  const [focus, setFocus] = useState('')
  const [kind, setKind] = useState<Kind>('person')
  const waiting = data?.waiting ?? 0
  useEffect(() => {
    if (!waiting) return
    const timer = setInterval(() => void reload(), 4000)
    return () => clearInterval(timer)
  }, [waiting, reload])

  if (!data) return <div className="skel" style={{ minHeight: 320 }} />
  if (!data.all.length)
    return (
      <div className="cd empty">
        <I.tree />
        <h3>{t('ask.map_none')}</h3>
        <p style={{ marginTop: 4 }}>{t(waiting ? 'ask.reading' : 'ask.nothing_text')}</p>
      </div>
    )
  const links = (id: string) => data.links.filter((l) => l.a === id || l.b === id).length
  const middle =
    data.all.find((one) => one.id === focus) ??
    data.all.filter((one) => one.kind === 'person').reduce<Entity | undefined>((best, one) => (!best || links(one.id) > links(best.id) ? one : best), undefined) ??
    data.all[0]
  const shown = data.all.filter((one) => one.kind === kind)
  const same = async (a: Entity, b: Entity, yes: boolean) => {
    try {
      await api('POST', `/map/${a.id}/${yes ? 'same' : 'apart'}`, { other: b.id })
      await reload()
    } catch {
      toast(t('memories.try_again'))
    }
  }

  return (
    <>
      {waiting > 0 && <p className="ask-wait" role="status"><i /><i /><i />{t('ask.reading')}</p>}
      <Sample source={data.source}>{t('ask.map_sample')}</Sample>
      <Picture data={data} middle={middle} onPick={setFocus} />
      <Button variant="ghost" data-testid="ask.open-middle" onClick={() => navigate(`/map/${middle.id}`)}>
        {t('ask.open_one', { name: label(middle) })}
      </Button>

      {data.same.length > 0 && (
        <section>
          <div className="sec"><h2>{t('ask.same_title')}</h2></div>
          <div className="st">
            {data.same.map(({ a, b }) => (
              <div key={a.id + b.id} className="cd" data-testid="ask.same">
                <div className="rw"><Face one={a} /><Face one={b} /><p className="g" style={{ color: 'var(--ink)' }}>{t(a.kind === 'person' ? 'ask.same_person' : 'ask.same_place', { a: label(a), b: label(b) })}</p></div>
                <div className="ask-two">
                  <Button variant="ghost" onClick={() => void same(a, b, true)}>{t('ask.yes')}</Button>
                  <Button variant="ghost" onClick={() => void same(a, b, false)}>{t('ask.no')}</Button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <div className="tabs" role="group" aria-label={t('ask.kinds')}>
        {KINDS.map((key) => (
          <button key={key} type="button" aria-pressed={kind === key} data-testid={`ask.kind-${key}`} onClick={() => setKind(key)}>{t(`ask.kind.${key}`)}</button>
        ))}
      </div>
      {!shown.length && <p className="mu">{t('ask.kind_none')}</p>}
      {shown.map((one) => (
        <Li key={one.id} testid="ask.entity" icon={<Face one={one} />} to={`/map/${one.id}`}
          title={<span dir="auto">{label(one)}{one.user_id === me?.id ? ` (${t('ui.common.you')})` : ''}</span>}
          sub={t(one.echoes === 1 ? 'ask.in_one' : 'ask.in_many', { n: one.echoes })} />
      ))}
    </>
  )
}

/** One in the middle and those it is linked to around it. The list below holds the same names,
 *  so nothing here is only in the picture. */
function Picture({ data, middle, onPick }: { data: MapData; middle: Entity; onPick: (id: string) => void }) {
  const t = useT()
  const label = useLabel()
  const near = data.links
    .filter((link) => link.a === middle.id || link.b === middle.id)
    .sort((x, y) => y.n - x.n)
    .map((link) => ({ n: link.n, one: data.all.find((e) => e.id === (link.a === middle.id ? link.b : link.a)) }))
    .filter((link): link is { n: number; one: Entity } => !!link.one)
  const around = near.slice(0, AROUND)
  const at = (i: number) => {
    const angle = (i / around.length) * 2 * Math.PI - Math.PI / 2
    return { x: 50 + 36 * Math.cos(angle), y: 50 + 38 * Math.sin(angle) }
  }
  return (
    <>
    <div className="ask-map" role="group" aria-label={t('ask.around', { name: label(middle) })}>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        {around.map(({ n, one }, i) => <line key={one.id} x1="50" y1="50" x2={at(i).x} y2={at(i).y} strokeWidth={Math.min(1 + n, 5)} vectorEffect="non-scaling-stroke" />)}
      </svg>
      <span className="ask-node mid" style={{ left: '50%', top: '50%' }}><Face one={middle} size={68} /><b dir="auto">{label(middle)}</b></span>
      {around.map(({ one }, i) => (
        <button key={one.id} type="button" className="ask-node" style={{ left: `${at(i).x}%`, top: `${at(i).y}%` }} data-testid="ask.near" onClick={() => onPick(one.id)}>
          <Face one={one} size={46} /><span dir="auto">{label(one)}</span>
        </button>
      ))}
    </div>
    {near.length > AROUND && <p className="ask-rest mu sm">{t('ask.rest', { n: near.length - AROUND })}</p>}
    </>
  )
}
