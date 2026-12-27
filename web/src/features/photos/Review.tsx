/** The snap before it goes: five seconds of your voice, and which group gets it. */
import { useEffect, useRef, useState } from 'react'
import type { Group } from '../../api'
import { useT } from '../../i18n'
import { toast } from '../../ui'
import { I } from '../../ui/icons'
import { record, type Recording } from '../../ui/recorder'
import { Op } from '../../ui/screen'
import type { Shot } from './store'

const VOICE_S = 5

type Props = {
  photo: Blob
  groups: Group[] | undefined
  preselected?: string
  onAgain: () => void
  onSend: (groupId: string, voice: Shot['voice']) => void
}

export function Review({ photo, groups, preselected, onAgain, onSend }: Props) {
  const t = useT()
  const [url, setUrl] = useState<string>()
  const [picked, setPicked] = useState(preselected)
  const [voice, setVoice] = useState<Shot['voice']>()
  /** Seconds left while listening, else undefined. */
  const [left, setLeft] = useState<number>()
  const recording = useRef<Recording>(undefined)
  const starting = useRef(false)
  const gone = useRef(false)
  const taken = useRef<Promise<Shot['voice']>>(Promise.resolve(undefined))
  const sent = useRef(false)
  const group = groups?.find((g) => g.id === picked) ?? groups?.[0]

  useEffect(() => {
    const made = URL.createObjectURL(photo)
    setUrl(made)
    return () => URL.revokeObjectURL(made)
  }, [photo])
  useEffect(() => {
    gone.current = false
    return () => {
      gone.current = true
      recording.current?.cancel()
    }
  }, [])

  /** Stop listening, if it is, and give what was said. Also called from the tick, so only refs. */
  const finish = () => {
    const current = recording.current
    if (current) {
      recording.current = undefined
      taken.current = current.stop().then((said) => {
        setLeft(undefined)
        if (!said.blob.size) return undefined
        setVoice(said)
        return said
      })
    }
    return taken.current
  }

  const listen = async () => {
    if (recording.current) return void finish()
    if (starting.current) return
    starting.current = true
    try {
      const made = await record({
        maxS: VOICE_S,
        onTick: (seconds) => {
          if (seconds >= VOICE_S) void finish()
          else setLeft(Math.ceil(VOICE_S - seconds))
        },
      })
      if (gone.current) return made.cancel()
      recording.current = made
      setLeft(VOICE_S)
    } catch {
      toast(t('ui.ask.mic_unavailable'))
    } finally {
      starting.current = false
    }
  }

  return (
    <>
      <div className="abs dark" style={{ top: 0, left: 0, right: 0, height: 390, overflow: 'hidden' }}>
        {url && <img className="full" src={url} alt={t('ui.review.alt')} />}
      </div>
      <div style={{ color: '#fff' }}>
        <div className="hd">
          <button type="button" className="rd" style={{ background: '#0c1712b3' }} aria-label={t('ui.review.again')} onClick={onAgain}>
            <I.back />
          </button>
        </div>
      </div>
      <div className="scr" style={{ top: 390, padding: '18px 20px 110px', background: '#fff' }}>
        <div className="z st">
          <button type="button" className="bt b2" style={left !== undefined ? { color: '#a5311c' } : undefined} onClick={() => void listen()}>
            {left !== undefined ? (
              <>
                <I.mic />
                <span>{left === 1 ? t('ui.review.listening_one') : t('ui.review.listening', { n: left })}</span>
              </>
            ) : voice ? (
              <>
                <I.chk />
                {t('ui.review.voice_added')}
              </>
            ) : (
              <>
                <I.mic />
                {t('ui.review.add_voice')}
              </>
            )}
          </button>
          <h2 style={{ marginTop: 20 }}>{t('ui.review.send_to')}</h2>
          {groups?.map((g) => (
            <Op key={g.id} on={g.id === group?.id} testid="photos.pick-group" onClick={() => setPicked(g.id)}>
              {g.name}
            </Op>
          ))}
          {groups?.length === 0 && <p>{t('photos.no_group')}</p>}
        </div>
      </div>
      <div className="abs" style={{ left: 0, right: 0, bottom: 0, padding: '10px 20px max(26px, env(safe-area-inset-bottom))', background: '#fff' }}>
        <button
          type="button"
          className="bt b1"
          disabled={!group}
          onClick={async () => {
            if (sent.current) return
            sent.current = true
            onSend(group!.id, await finish())
          }}
        >
          {t('ui.review.send')}
        </button>
      </div>
    </>
  )
}
