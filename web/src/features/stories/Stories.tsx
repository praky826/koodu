/** This week's question, your answer, and what others shared with you. */
import { useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useT } from '../../i18n'
import { useLoad } from '../../live'
import { Button } from '../../ui'
import { HearIt } from '../../ui/HearIt'
import { Hd, Scr } from '../../ui/screen'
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
  // Settings links here as /stories?circles=1 for the list of people.
  const fromSettings = useSearchParams()[0].get('circles') === '1'
  const [circles, setCircles] = useState(fromSettings)
  const [moved, setMoved] = useState(0)
  // "New" stays while you are on the screen, however often it is asked for again.
  const fresh = useRef(new Set<string>())
  week?.received.forEach((card) => card.is_new && fresh.current.add(card.id))

  return (
    <>
      <Hd title={t('core.stories')} back={fromSettings ? '/settings' : '/'} />
      <Scr pad="6px 20px 40px">
        {week && (
          <>
            <div className="now st" data-testid="stories.question">
              <p className="sm">{t('stories.this_week')}</p>
              <h2>{t(`question.${week.question_id}`)}</h2>
              <HearIt line={`question.${week.question_id}`} />
              {!week.answered && <Answer circlesMoved={moved} onPosted={reload} />}
            </div>
            {week.mine && (
              <div style={{ padding: '16px 0', borderBottom: '1px solid var(--line)' }}>
                <b>{t('stories.yours')}</b>
                <p style={{ whiteSpace: 'pre-wrap' }}>{week.mine.text}</p>
                {week.mine.loves > 0 && <p className="sm">{t('stories.loves', { n: week.mine.loves })}</p>}
              </div>
            )}
            {week.received.length > 0 && <h2 style={{ marginTop: 26 }}>{t('stories.received')}</h2>}
            {week.received.map((card) => (
              <Card key={card.id} card={card} fresh={fresh.current.has(card.id)} onChange={reload} />
            ))}
          </>
        )}
        <Button variant="ghost" data-testid="stories.circles" style={{ marginTop: 20 }} onClick={() => setCircles(true)}>
          {t('stories.circles')}
        </Button>
      </Scr>
      {circles && <Circles onMoved={() => setMoved((n) => n + 1)} onClose={() => setCircles(false)} />}
    </>
  )
}
