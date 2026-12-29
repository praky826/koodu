/** The family as this person sees it: a tree by what everyone is to them. What the echoes link
 *  together stays behind it, for Ask Koodu, and is read one person at a time. Outside a family
 *  courtyard it is only faces and names. */
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api, type Person } from '../../api'
import { useMe } from '../../auth'
import { useT } from '../../i18n'
import { useLoad } from '../../live'
import { Button, toast } from '../../ui'
import { Hd, Sample, Scr } from '../../ui/screen'
import { byKin, general, OTHER, ROWS } from '../courtyard/relations'
import { KinSheet, useKinLabel } from '../courtyard/Kin'
import { useCourtyard, useLabel, type Entity, type MapData } from './data'
import { Courtyards, Face } from './parts'

const FEW = 6 // others in the stories, before "Show all"
const LINE = 3 // faces side by side on a phone

export function FamilyMap() {
  const t = useT()
  const { groups, g, choose } = useCourtyard()
  const family = groups?.find((one) => one.id === g)?.type === 'family'
  return (
    <>
      <Hd title={t(!groups || family ? 'ask.map' : 'ask.people')} back="/memories" />
      <Scr pad="6px 20px 60px" style={{ '--col': '760px' } as React.CSSProperties}>
        <Courtyards groups={groups} g={g} choose={choose} />
        {g && groups && <Whole key={g} g={g} family={family} />}
      </Scr>
    </>
  )
}

const asPerson = (one: Entity): Person => ({ id: one.user_id!, name: one.name, called: one.mine.called, kin: one.mine.kin })

function Whole({ g, family }: { g: string; family: boolean }) {
  const t = useT()
  const label = useLabel()
  const navigate = useNavigate()
  const me = useMe()
  const { data, reload } = useLoad<MapData>(`/groups/${g}/map`, ['plant'])
  const [asked, setAsked] = useState<Entity>()
  const [all, setAll] = useState(false)
  const waiting = data?.waiting ?? 0
  useEffect(() => {
    if (!waiting) return
    const timer = setInterval(() => void reload(), 4000)
    return () => clearInterval(timer)
  }, [waiting, reload])

  if (!data) return <div className="skel" style={{ minHeight: 320 }} />
  const people = [...data.all, ...data.quiet].filter((one) => one.kind === 'person')
  const here = people.filter((one) => one.user_id)
  const others = people.filter((one) => !one.user_id && one.echoes)
  const self = here.find((one) => one.user_id === me.id)
  const theirs = here.filter((one) => one !== self)
  // Whom the stories speak of most, where the demo's guide sends a visitor.
  const most = theirs.reduce<Entity | undefined>((a, b) => (b.echoes > (a?.echoes ?? 0) ? b : a), undefined)?.id
  const open = (one: Entity) => navigate(`/map/${one.id}`)
  const same = async (a: Entity, b: Entity, yes: boolean) => {
    try {
      await api('POST', `/map/${a.id}/${yes ? 'same' : 'apart'}`, { other: b.id })
      await reload()
    } catch {
      toast(t('memories.try_again'))
    }
  }
  const doubt = data.same[0]

  return (
    <>
      <p className="mu">{t(family ? 'ask.map_text' : 'ask.people_text')}</p>
      {waiting > 0 && <p className="ask-wait" role="status"><i /><i /><i />{t('ask.reading')}</p>}
      <Sample source={data.source}>{t('ask.map_sample')}</Sample>
      {family ? <Tree self={self} theirs={theirs} most={most} onOpen={open} onAsk={setAsked} /> : (
        <div className="fam-faces">{[...(self ? [self] : []), ...theirs].map((one) => <Node key={one.id} one={one} me={one === self} onOpen={open} />)}</div>
      )}

      {others.length > 0 && (
        <section>
          <div className="sec"><h2>{t('ask.others')}</h2></div>
          <div className="fam-faces">{others.slice(0, all ? undefined : FEW).map((one) => <Node key={one.id} one={one} onOpen={open} />)}</div>
          {!all && others.length > FEW && <Button variant="quiet" data-testid="ask.all" onClick={() => setAll(true)}>{t('ask.show_all', { n: others.length })}</Button>}
        </section>
      )}

      {doubt && (
        <section>
          <div className="sec"><h2>{t('ask.same_title')}</h2></div>
          <div className="cd" data-testid="ask.same">
            <div className="rw"><Face one={doubt.a} /><Face one={doubt.b} /><p className="g" style={{ color: 'var(--ink)' }}>{t(doubt.a.kind === 'person' ? 'ask.same_person' : 'ask.same_place', { a: label(doubt.a), b: label(doubt.b) })}</p></div>
            <div className="ask-two">
              <Button variant="ghost" onClick={() => void same(doubt.a, doubt.b, true)}>{t('ask.yes')}</Button>
              <Button variant="ghost" onClick={() => void same(doubt.a, doubt.b, false)}>{t('ask.no')}</Button>
            </div>
          </div>
        </section>
      )}
      {asked && <KinSheet person={asPerson(asked)} onClose={() => setAsked(undefined)} onSaved={() => void reload()} />}
    </>
  )
}

function Tree({ self, theirs, most, onOpen, onAsk }: { self?: Entity; theirs: Entity[]; most?: string; onOpen: (one: Entity) => void; onAsk: (one: Entity) => void }) {
  const t = useT()
  const rows = ROWS.map(({ gen, kins }) => ({
    gen,
    who: [
      ...(gen === 0 && self ? [self] : []),
      ...theirs.filter((one) => kins.includes(general(one.mine.kin))).sort((a, b) => byKin(a.mine.kin, b.mine.kin)),
    ],
  })).filter((row) => row.who.length)
  // Their own word says who they are, when none of the usual ones does.
  const also = theirs.filter((one) => one.mine.kin === OTHER || (!one.mine.kin && one.mine.called))
  const unset = theirs.filter((one) => !one.mine.kin && !one.mine.called)
  return (
    <>
      <div className="fam" data-testid="ask.tree">
        {rows.map(({ gen, who }) => (
          <section key={gen} className="fam-row" data-testid={`ask.gen${gen}`} aria-label={t(`ask.gen.${gen + 2}`)}>
            <h2>{t(`ask.gen.${gen + 2}`)}</h2>
            {lines(who).map((line) => (
              <div key={line[0].id} className="fam-line">{line.map((one) => <Node key={one.id} one={one} me={one === self} most={one.id === most} onOpen={onOpen} />)}</div>
            ))}
          </section>
        ))}
      </div>
      {also.length > 0 && (
        <section>
          <div className="sec"><h2>{t('ask.gen.also')}</h2></div>
          <div className="fam-faces">{also.map((one) => <Node key={one.id} one={one} most={one.id === most} onOpen={onOpen} />)}</div>
        </section>
      )}
      {unset.length > 0 && (
        <section data-testid="ask.unset">
          <div className="sec"><h2>{t('ask.unset')}</h2></div>
          <div className="st">
            {unset.map((one) => (
              <div key={one.id} className="cd rw">
                <button type="button" className="g rw" onClick={() => onOpen(one)}><Face one={one} /><b className="g" dir="auto">{one.name}</b></button>
                <button type="button" className="chip" data-testid="ask.set" aria-label={t('courtyard.kin_title', { name: one.name })} onClick={() => onAsk(one)}>{t('courtyard.kin_choose')}</button>
              </div>
            ))}
          </div>
        </section>
      )}
    </>
  )
}

/** Short lines that differ by one at most: four are two and two, never three and one. */
function lines(who: Entity[]) {
  const n = Math.ceil(who.length / LINE)
  return Array.from({ length: n }, (_, i) => who.slice(Math.round((i * who.length) / n), Math.round(((i + 1) * who.length) / n)))
}

function Node({ one, me = false, most = false, onOpen }: { one: Entity; me?: boolean; most?: boolean; onOpen: (one: Entity) => void }) {
  const t = useT()
  const label = useLabel()
  const kin = useKinLabel()
  const under = kin(one.mine.kin) || (one.mine.called ? one.name : '')
  return (
    <button type="button" className={`fam-node ${me ? 'me' : ''}`} data-testid={one.user_id ? 'ask.member' : 'ask.entity'} data-most={most || undefined} onClick={() => onOpen(one)}>
      <Face one={one} size={62} />
      <b dir="auto">{me ? t('ui.common.you') : label(one)}</b>
      {under && <span className="mu">{under}</span>}
    </button>
  )
}
