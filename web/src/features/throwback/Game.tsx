import { useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { api } from '../../api'
import { emit } from '../../bus'
import { useT } from '../../i18n'
import { useLoad } from '../../live'
import { Button, Sheet, toast } from '../../ui'
import { I } from '../../ui/icons'
import { Hd, Sample, Scr } from '../../ui/screen'
import { Words } from '../../ui/Words'
import type { Play } from './types'

export function Game() {
  const t = useT()
  const navigate = useNavigate()
  const { id = '' } = useParams()
  const { data, error, reload } = useLoad<Play>(`/games/${id}`, ['plant'])
  const [removing, setRemoving] = useState(false)

  const act = async (method: string, path: string) => {
    try {
      await api(method, path)
      return true
    } catch {
      toast(t('play.failed'))
      return false
    }
  }
  const remove = async () => {
    if (data && (await act('DELETE', `/games/${id}`))) navigate(`/play?g=${data.group_id}`, { replace: true })
  }

  if (!data)
    return (
      <>
        <Hd title={t('play.title')} back="/" />
        <Scr>
          {error ? (
            <div className="cd empty">
              <I.pic />
              <h3>{t('play.gone')}</h3>
              <button type="button" className="bt b1" style={{ marginTop: 16 }} onClick={() => navigate('/')}>
                {t('play.back')}
              </button>
            </div>
          ) : (
            <div className="skel" style={{ minHeight: 300 }} role="status" aria-label={t('play.loading')} />
          )}
        </Scr>
      </>
    )

  const knows = data.answer !== undefined
  return (
    <>
      <Hd title={t('play.title')} back={`/play?g=${data.group_id}`} />
      <Scr pad="0 18px 40px">
        <div className="play-photo pop">
          <img src={`/api/games/${id}/image`} alt={t('play.photo_alt')} />
          <span className="chip">{data.mine ? t('play.by_you') : t('play.by', { name: data.by })}</span>
        </div>

        {data.solved && data.state === 'open' && (
          <div className="ct" style={{ marginTop: 18 }} role="status">
            <h1 style={{ color: 'var(--sprout)' }}>{t('play.right')}</h1>
            <p style={{ marginTop: 6 }}>{t('play.right_text', { name: data.by })}</p>
          </div>
        )}

        {knows && (
          <div className="cd" style={{ marginTop: 16 }} data-testid="play.answer">
            <p className="sm">{t('play.answer_was')}</p>
            <h2>{data.answer}</h2>
            {data.story ? (
              <>
                <p className="sm" style={{ margin: '14px 0 4px' }}>{t('play.story_was')}</p>
                <Words kind="game" id={id} text={data.story} lang={data.lang} />
              </>
            ) : (
              !data.mine && <p style={{ marginTop: 10 }}>{t('play.no_story', { name: data.by })}</p>
            )}
            {data.mine && data.state === 'open' && <p className="sm" style={{ marginTop: 8 }}>{t('play.own_view')}</p>}
          </div>
        )}

        {data.mine && data.state === 'open' && data.clue_count > 0 && (
          <div style={{ marginTop: 14 }}>
            <button type="button" className="bt b1" onClick={async () => {
              if (await act('POST', `/games/${id}/reveal`)) void reload()
            }}>
              {t('play.reveal')}
            </button>
            <p className="sm ct" style={{ marginTop: 8 }}>{t('play.reveal_text')}</p>
          </div>
        )}
        {data.mine && data.clue_count === 0 && <ClueForm id={id} first onDone={reload} groupId={data.group_id} />}

        {!knows && <GuessBox play={data} onDone={reload} />}

        {data.clue_count > 0 && (
          <>
            <div className="sec">
              <h2>{t('play.clues')}</h2>
            </div>
            <div style={{ margin: '-4px 0 10px' }}>
              <Sample source={data.source}>{t('play.clues_sample')}</Sample>
            </div>
            <div className="st">
              {Array.from({ length: data.clue_count }, (_, n) =>
                data.clues[n] ? (
                  <div key={n} className="cd play-clue" style={{ display: 'flex' }} data-testid="play.clue">
                    <b aria-label={t('play.clue', { n: n + 1 })}>{n + 1}</b>
                    <div className="g">
                      <Words kind="game" id={`${id}:${n}`} text={data.clues[n]} lang={data.clue_lang} />
                    </div>
                  </div>
                ) : (
                  <div key={n} className="cd play-shut" style={{ display: 'flex' }}>
                    <b>
                      <I.lock />
                    </b>
                    <span>{t('play.clue', { n: n + 1 })}</span>
                  </div>
                ),
              )}
            </div>
            {!knows && (
              <p className="sm" style={{ marginTop: 10 }}>
                {t(data.clues.length < data.clue_count ? 'play.more_clue' : 'play.last_clue')}
              </p>
            )}
          </>
        )}

        {!!data.right?.length && (
          <>
            <div className="sec">
              <h2>{t('play.right_list')}</h2>
            </div>
            <div className="cd st">
              {data.right.map((r, n) => (
                <p key={n} style={{ color: 'var(--ink)' }}>{t('play.right_words', r)}</p>
              ))}
            </div>
          </>
        )}

        {data.mine && data.can_edit_clues && data.clue_count > 0 && <ClueForm id={id} onDone={reload} groupId={data.group_id} />}
        {data.mine && (
          <button type="button" className="bt b3 danger" style={{ marginTop: 14 }} onClick={() => setRemoving(true)}>
            {t('play.remove')}
          </button>
        )}
        {data.state === 'done' && !data.mine && (
          <button type="button" className="bt b1" style={{ marginTop: 22 }} onClick={() => navigate(`/play/new?g=${data.group_id}`)}>
            <I.pic />
            {t('play.another')}
          </button>
        )}
      </Scr>
      {removing && (
        <Sheet title={t('play.remove_sure')} onClose={() => setRemoving(false)}>
          <Button variant="danger" onClick={() => void remove()}>
            {t('play.remove_yes')}
          </Button>
        </Sheet>
      )}
    </>
  )
}

function GuessBox({ play, onDone }: { play: Play; onDone: () => Promise<unknown> }) {
  const t = useT()
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [said, setSaid] = useState('')
  const form = useRef<HTMLFormElement>(null)
  const guess = async () => {
    if (!text.trim() || busy) return
    setBusy(true)
    setSaid('')
    try {
      const { right, game } = await api<{ right: boolean; game: Play }>('POST', `/games/${play.id}/guess`, { text: text.trim() })
      emit('contact', { group_id: play.group_id, kind: 'game' })
      if (!right) setSaid(t(game.clues.length > play.clues.length ? 'play.not_yet_clue' : 'play.not_yet'))
      setText('')
      const screen = form.current?.closest('.scr')
      await onDone()
      if (right) screen?.scrollTo({ top: 0 }) // where the good news is
    } catch {
      setSaid(t('play.failed'))
    } finally {
      setBusy(false)
    }
  }
  return (
    <form
      ref={form}
      className="cd stack"
      style={{ marginTop: 16, display: 'flex' }}
      onSubmit={(e) => {
        e.preventDefault()
        void guess()
      }}
    >
      <label>
        <h2>{t('play.guess')}</h2>
        <input type="text" maxLength={120} value={text} placeholder={t('play.guess_hint')} onChange={(e) => setText(e.target.value)} data-testid="play.guess" />
      </label>
      <button type="submit" className="bt b1" disabled={busy || !text.trim()}>
        {t(busy ? 'play.checking' : 'play.send')}
      </button>
      <p role="status" hidden={!said} style={{ color: 'var(--ink)', fontWeight: 500 }}>
        {said}
      </p>
      {play.tries.length > 0 && (
        <p className="sm">
          {t('play.tries')}: {play.tries.join(', ')}. {t('play.only_you')}
        </p>
      )}
    </form>
  )
}

function ClueForm({ id, groupId, first = false, onDone }: { id: string; groupId: string; first?: boolean; onDone: () => Promise<unknown> }) {
  const t = useT()
  const [open, setOpen] = useState(first)
  const [clues, setClues] = useState(['', '', ''])
  const [busy, setBusy] = useState(false)
  if (!open)
    return (
      <button type="button" className="bt b3" style={{ marginTop: 14 }} onClick={() => setOpen(true)}>
        {t('play.edit_clues')}
      </button>
    )
  const save = async () => {
    setBusy(true)
    try {
      await api('PUT', `/games/${id}/clues`, { clues })
      if (first) emit('contact', { group_id: groupId, kind: 'game' })
      setOpen(false)
      await onDone()
    } catch {
      toast(t('play.failed'))
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="cd stack" style={{ marginTop: 16, display: 'flex' }}>
      <h2>{t('play.write_clues')}</h2>
      <p>{t(first ? 'play.write_clues_text' : 'play.edit_clues_text')}</p>
      {clues.map((clue, n) => (
        <label key={n}>
          {t('play.clue', { n: n + 1 })}
          <input type="text" maxLength={160} value={clue} placeholder={t('play.clue_hint')} onChange={(e) => setClues(clues.map((c, i) => (i === n ? e.target.value : c)))} />
        </label>
      ))}
      <button type="button" className="bt b1" disabled={busy || clues.some((c) => !c.trim())} onClick={() => void save()}>
        {t('play.save_clues')}
      </button>
    </div>
  )
}
