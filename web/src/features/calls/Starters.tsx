/** Questions that go on from what people kept from a call. Nothing is shown when there are none. */
import { useState } from 'react'
import { useT } from '../../i18n'
import { useLoad } from '../../live'
import './calls.css'

type Starter = { id: string; text: string; lang: string }

/** `use`: put it in the message box. Without it the question is only there to be asked aloud. */
export function Starters({ groupId, use }: { groupId: string; use?: (question: string) => void }) {
  const t = useT()
  const { data } = useLoad<Starter[]>(`/groups/${groupId}/call/starters`)
  const [at, setAt] = useState(0)
  if (!data?.length) return null
  const one = data[at % data.length]
  return (
    <div className={use ? 'cd talk-in' : 'calls-ask'} data-testid="calls.starter">
      <p className="sm">{t('calls.starter')}</p>
      <b dir="auto" lang={one.lang}>{one.text}</b>
      <div className="rw">
        {use && <button type="button" className="chip" onClick={() => use(one.text)}>{t('connect.open')}</button>}
        {data.length > 1 && <button type="button" className="chip" onClick={() => setAt(at + 1)}>{t('connect.another')}</button>}
      </div>
    </div>
  )
}
