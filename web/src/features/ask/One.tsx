/** One person, place, event or thing: what the echoes say, the words it came from, and ways to
 *  put it right. */
import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { api } from '../../api'
import { getLang, useT } from '../../i18n'
import { useLoad } from '../../live'
import { Button, Sheet, toast } from '../../ui'
import { I } from '../../ui/icons'
import { Hd, Li, Sample, Scr } from '../../ui/screen'
import { useLabel, type Entity, type Fact, type MapData, type OneData } from './data'
import { Face, Source } from './parts'

export function One() {
  const { id = '' } = useParams()
  const t = useT()
  const { data, error, reload } = useLoad<OneData>(`/map/${id}`, ['plant'])
  if (!data)
    return (
      <>
        <Hd title={t('ask.map')} back="/map" />
        <Scr>{error ? <div className="cd empty"><I.tree /><h3>{t('ask.one_gone')}</h3></div> : <div className="skel" style={{ minHeight: 220 }} />}</Scr>
      </>
    )
  return <Open key={data.id} one={data} reload={reload} />
}

function Open({ one, reload }: { one: OneData; reload: () => Promise<unknown> }) {
  const t = useT()
  const label = useLabel()
  const navigate = useNavigate()
  const [sheet, setSheet] = useState<'name' | 'same'>()
  const [taken, setTaken] = useState<string>()
  const back = `/map?g=${one.group_id}`
  // "Appa lived in Chennai", but "Appa Chennai lived in" in the languages whose verb comes last.
  // Tamil's words are labels ("Appa, place lived: Chennai") and stay in the middle.
  const last = !['en', 'ta'].includes(getLang())
  const relation = (fact: Fact) => <span>{t(`ask.rel.${fact.relation}`)}</span>
  const change = async (work: Promise<unknown>, done?: () => void) => {
    try {
      await work
      done?.()
      await reload()
    } catch {
      toast(t('memories.try_again'))
    }
  }
  const wrong = (fact: Fact) => change(api('PATCH', `/facts/${fact.id}`, { removed: true }), () => setTaken(fact.id))

  return (
    <>
      <Hd title={t(`ask.kind_one.${one.kind}`)} back={back} />
      <Scr pad="6px 20px 60px" style={{ '--col': '760px' } as React.CSSProperties}>
        <div className="rw">
          <Face one={one} size={64} />
          <span className="g">
            <h1 dir="auto" data-testid="ask.name">{label(one)}</h1>
            {one.called.length > 0 && <span className="mu sm" dir="auto">{t('ask.called', { names: one.called.join(', ') })}</span>}
          </span>
        </div>
        <Button style={{ marginTop: 16 }} data-testid="ask.about" onClick={() => navigate(`/ask?g=${one.group_id}&q=${encodeURIComponent(t('ask.try', { name: label(one) }))}`)}>{t('ask.about')}</Button>

        <div className="sec"><h2>{t('ask.told')}</h2><Sample source={one.source}>{t('ask.map_sample')}</Sample></div>
        {taken && (
          <div className="cd rw" role="status">
            <p className="g">{t('ask.taken')}</p>
            <button type="button" className="chip" onClick={() => void change(api('PATCH', `/facts/${taken}`, { removed: false }), () => setTaken(undefined))}>{t('ask.undo')}</button>
          </div>
        )}
        {!one.facts.length && !one.also.length && <p className="mu">{t('ask.told_none')}</p>}
        <div className="st">
          {one.facts.map((fact) => (
            <div key={fact.id} className="cd ask-fact" data-testid="ask.fact">
              <p className="ask-line">
                <Name one={fact.a} here={one.id} /> {!last && relation(fact)} {fact.b && <Name one={fact.b} here={one.id} />} {last && relation(fact)}
              </p>
              <Source echo={fact.echo} quote={fact.quote} />
              <button type="button" className="ask-wrong" data-testid="ask.wrong" onClick={() => void wrong(fact)}>{t('ask.wrong')}</button>
            </div>
          ))}
        </div>
        {one.also.length > 0 && (
          <>
            <div className="sec"><h2>{t('ask.also')}</h2></div>
            <div className="cd">{one.also.map((echo) => <Source key={echo.id} echo={echo} />)}</div>
          </>
        )}

        <div className="sec"><h2>{t('ask.fix')}</h2></div>
        {!one.user_id && <Li icon={<I.pen />} title={t('ask.rename')} testid="ask.rename" onClick={() => setSheet('name')} />}
        {one.kind !== 'time' && <Li icon={<I.link />} title={t('ask.join')} testid="ask.join" onClick={() => setSheet('same')} />}
        {one.joined.map((part) => (
          <Li key={part.id} icon={<I.x />} title={t('ask.part', { name: part.name || '…' })} testid="ask.part" onClick={() => void change(api('POST', `/map/${part.id}/part`))} />
        ))}
      </Scr>
      {sheet === 'name' && <Rename one={one} onClose={() => setSheet(undefined)} onSave={(name) => change(api('PATCH', `/map/${one.id}`, { name }), () => setSheet(undefined))} />}
      {sheet === 'same' && (
        <Join one={one} onClose={() => setSheet(undefined)}
          onPick={(other) => change(api<OneData>('POST', `/map/${one.id}/same`, { other: other.id }).then((now) => { setSheet(undefined); if (now.id !== one.id) navigate(`/map/${now.id}`, { replace: true }) }))} />
      )}
    </>
  )
}

function Name({ one, here }: { one: Entity; here: string }) {
  const label = useLabel()
  const navigate = useNavigate()
  if (one.id === here) return <b dir="auto">{label(one)}</b>
  return <button type="button" className="ask-name" dir="auto" onClick={() => navigate(`/map/${one.id}`)}>{label(one)}</button>
}

function Rename({ one, onSave, onClose }: { one: OneData; onSave: (name: string) => void; onClose: () => void }) {
  const t = useT()
  const label = useLabel()
  const [name, setName] = useState(label(one))
  return (
    <Sheet title={t('ask.rename')} onClose={onClose}>
      <form className="st" onSubmit={(event) => { event.preventDefault(); onSave(name.trim()) }}>
        <p className="mu sm">{t('ask.rename_text')}</p>
        <input type="text" value={name} maxLength={60} dir="auto" aria-label={t('ask.rename')} data-testid="ask.new-name" onChange={(event) => setName(event.target.value)} />
        <Button type="submit" data-testid="ask.save-name">{t('ask.save')}</Button>
      </form>
    </Sheet>
  )
}

function Join({ one, onPick, onClose }: { one: OneData; onPick: (other: Entity) => void; onClose: () => void }) {
  const t = useT()
  const label = useLabel()
  const { data } = useLoad<MapData>(`/groups/${one.group_id}/map`)
  const others = data && [...data.all, ...data.quiet].filter((e) => e.kind === one.kind && e.id !== one.id && !(e.user_id && one.user_id))
  return (
    <Sheet title={t('ask.join')} onClose={onClose}>
      <p className="mu sm">{t('ask.join_text', { name: label(one) })}</p>
      {others?.length === 0 && <p>{t('ask.join_none')}</p>}
      {others?.map((other) => <Li key={other.id} icon={<Face one={other} />} title={label(other)} testid="ask.other" onClick={() => onPick(other)} />)}
    </Sheet>
  )
}
