/** /g/:id/plant: how the tulsi grows, in plain words. No points and nobody's share. */
import type { ReactNode } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import type { GroupWithMembers } from '../../api'
import { useT } from '../../i18n'
import { useLoad } from '../../live'
import { Button } from '../../ui'
import { I } from '../../ui/icons'
import { Foot, Hd, Scr } from '../../ui/screen'

const RULES: [string, ReactNode][] = [
  ['people', <I.users />],
  ['kinds', <I.branch />],
  ['together', <I.heart />],
  ['bloom', <I.leaf />],
  ['never', <I.pot />],
]

export function PlantPage() {
  const t = useT()
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const { data: group, error } = useLoad<GroupWithMembers>(`/groups/${id}`)
  if (error) return <Hd title={t(error.messageKey)} back="/" />
  return (
    <>
      <Hd title={t('plant.title')} back={`/g/${id}`} />
      {group && (
        <Scr pad="4px 20px 130px">
          <div data-testid="plant.view">
            <p style={{ fontSize: 20, color: 'var(--ink)', marginBottom: 18 }}>{t('plant.lead', { group: group.name })}</p>
            <div className="st">
              {RULES.map(([key, icon]) => (
                <div key={key} className="cd rw" style={{ alignItems: 'flex-start' }}>
                  <span className="tl">{icon}</span>
                  <div className="g">
                    <h3>{t(`plant.${key}`)}</h3>
                    <p style={{ marginTop: 3 }}>{t(`plant.${key}_text`)}</p>
                  </div>
                </div>
              ))}
            </div>
            <p className="ct" style={{ marginTop: 18 }}>{t('plant.nobody')}</p>
          </div>
        </Scr>
      )}
      <Foot>
        <Button onClick={() => navigate(`/moments/new?g=${id}`)}><I.cam />{t('plant.button')}</Button>
      </Foot>
    </>
  )
}
