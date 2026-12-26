/** This week's question, your answer, and what others shared with you. */
import { useRef, useState } from 'react'
import { useT } from '../../i18n'
import { useLoad } from '../../live'
import { Tabs } from '../../screens/Tabs'
import { Button, Header } from '../../ui'
import { HearIt } from '../../ui/HearIt'
import { Answer } from './Answer'
import { Card, type StoryCard } from './Card'
import { Circles } from './Circles'

type Week = {
  question_id: string
  answered: boolean
  mine?: { text: string; loves: number }
  received: StoryCard[]
}

export function Stories() {
  const t = useT()
  const { data: week, reload } = useLoad<Week>('/stories/week')
  const [circles, setCircles] = useState(false)
  const [moved, setMoved] = useState(0)
  // "New" stays while you are on the screen, however often it is asked for again.
  const fresh = useRef(new Set<string>())
  week?.received.forEach((card) => card.is_new && fresh.current.add(card.id))

  return (
    <>
      <Header title={t('core.stories')} />
      <Tabs />
      {week && (
        <>
          <div className="card stories-question" data-testid="stories.question">
            <h2>{t(`question.${week.question_id}`)}</h2>
            <HearIt line={`question.${week.question_id}`} />
          </div>
          {!week.answered && <Answer circlesMoved={moved} onPosted={reload} />}
          {week.mine && (
            <div className="card">
              <b>{t('stories.yours')}</b>
              <p className="stories-words">{week.mine.text}</p>
              {week.mine.loves > 0 && <p className="hint">{t('stories.loves', { n: week.mine.loves })}</p>}
            </div>
          )}
          {week.received.length > 0 && <h2>{t('stories.received')}</h2>}
          <ul className="list">
            {week.received.map((card) => (
              <li key={card.id}>
                <Card card={card} fresh={fresh.current.has(card.id)} onChange={reload} />
              </li>
            ))}
          </ul>
        </>
      )}
      <Button variant="ghost" data-testid="stories.circles" onClick={() => setCircles(true)}>
        {t('stories.circles')}
      </Button>
      {circles && (
        <Circles
          onMoved={() => setMoved((n) => n + 1)}
          onClose={() => setCircles(false)}
        />
      )}
    </>
  )
}
