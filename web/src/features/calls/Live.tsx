/**
 * Who is in the call now. With LiveKit there is sound and video; without it the sample
 * clips and initials stand in, and a label says so (R26).
 */
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useMe } from '../../auth'
import { useT } from '../../i18n'
import { I } from '../../ui/icons'
import { SignedInBar } from '../../ui/StatusBar'
import { Av, Clip } from '../../ui/screen'
import { Hum } from './Hum'
import type { Media, Video, Voice } from './livekit'
import type { Joined } from './types'

const CLIPS = ['stove', 'fan'] as const
/** The prototype's rhythm of who is speaking, where nobody can be heard. */
const RHYTHM = [0, 2, 0, 9]

type Props = { call: Joined; onLeave: () => void; onFail: () => void }

export function Live({ call, onLeave, onFail }: Props) {
  const t = useT()
  const me = useMe()
  const one = call.kind === 'person'
  const fake = call.mode === 'fake'

  const [videos, setVideos] = useState<Video[]>([])
  const [voices, setVoices] = useState<Voice[]>([])
  const [blocked, setBlocked] = useState(false)
  const [muted, setMuted] = useState(false)
  const [video, setVideo] = useState(true)
  const [own, setOwn] = useState<MediaStream>()
  const [noCamera, setNoCamera] = useState(false)
  const [game, setGame] = useState(false)
  const [seconds, setSeconds] = useState(0)
  const media = useRef<Media>(undefined)
  const wanted = useRef({ mic: true, camera: true })
  const gone = useRef(false)
  const fail = useRef(onFail)
  fail.current = onFail

  useEffect(() => {
    const began = Date.now()
    const timer = setInterval(() => setSeconds(Math.floor((Date.now() - began) / 1000)), 500)
    return () => clearInterval(timer)
  }, [])

  useEffect(() => {
    const { url, token } = call
    if (call.mode !== 'livekit' || !url || !token) return
    let over = false
    import('./livekit')
      .then((livekit) => {
        if (over) return
        media.current = livekit.open(
          url,
          token,
          { videos: setVideos, voices: setVoices, blocked: setBlocked, lost: () => fail.current() },
          wanted.current,
        )
      })
      .catch(() => fail.current())
    return () => {
      over = true
      media.current?.close()
      media.current = undefined
    }
  }, [call.mode, call.url, call.token])

  useEffect(() => () => own?.getTracks().forEach((track) => track.stop()), [own])
  useEffect(() => {
    gone.current = false
    return () => void (gone.current = true)
  }, [])

  const turnCamera = (is: boolean) => {
    setVideo(is)
    wanted.current.camera = is
    media.current?.camera(is)
    if (!is) setOwn(undefined)
  }
  const useCamera = async () => {
    turnCamera(true)
    if (!fake) return
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' } })
      if (gone.current) stream.getTracks().forEach((track) => track.stop())
      else setOwn(stream)
    } catch {
      setNoCamera(true)
    }
  }
  const mute = () => {
    setMuted(!muted)
    wanted.current.mic = muted
    media.current?.mic(muted)
  }

  // Names come from the server's list, which leaves out blocked people. A picture goes on
  // the tile with its name; any other picture gets a tile without one.
  const mine = me.name || me.handle
  const others = [...call.present]
  const at = others.indexOf(mine)
  if (at >= 0) others.splice(at, 1)
  const free = videos.filter((v) => !v.mine)
  const theirs = others.map((name) => {
    const i = free.findIndex((v) => v.name === name)
    return { name, video: i < 0 ? undefined : free.splice(i, 1)[0] }
  })
  const speaking = fake && !one ? RHYTHM[Math.floor(seconds / 2.2) % 4] : -1
  const voiceOf = (name: string) => voices.find((v) => !v.mine && v.name === name)

  const myVideo = videos.find((v) => v.mine)
  const picture = !video ? null : own ? <Own stream={own} /> : myVideo ? <Picture video={myVideo} mirror /> : null
  const myTile = (
    <>
      {picture ?? (
        <span className="full" style={{ display: 'grid', placeItems: 'center', alignContent: 'center', gap: 10 }}>
          <Av name={t('ui.common.you')} size={60} />
          {!one && !game && !noCamera && (
            <button
              type="button"
              style={{ background: '#ffffff2b', borderRadius: 12, minHeight: 48, padding: '0 12px', fontWeight: 600, fontSize: 16 }}
              onClick={() => void useCamera()}
            >
              {t('ui.call.use_camera')}
            </button>
          )}
        </span>
      )}
      <span className="nm">
        {muted && <I.mute />}
        {t('ui.common.you')}
      </span>
    </>
  )

  const theirTile = (name: string, shown: Video | undefined, i: number, size: number): ReactNode => (
    <>
      {shown ? (
        <Picture video={shown} />
      ) : fake && CLIPS[one ? 1 : i] ? (
        <Clip name={CLIPS[one ? 1 : i]} />
      ) : (
        <span className="full" style={{ display: 'grid', placeItems: 'center' }}>
          <Av name={name} size={size} />
        </span>
      )}
      <span className="nm">
        {voiceOf(name)?.muted && <I.mute />}
        {name}
      </span>
    </>
  )

  const tiles = [
    ...theirs.map(({ name, video: shown }, i) => ({
      key: `${name}-${i}`,
      person: true,
      sp: voiceOf(name)?.speaking || speaking === i,
      body: theirTile(name, shown, i, 76),
    })),
    ...free.map((shown) => ({ key: shown.id, person: false, sp: false, body: <Picture video={shown} /> })),
    { key: 'me', person: true, sp: !!voices.find((v) => v.mine)?.speaking, body: myTile },
  ]
  const columns = tiles.length > 8 ? 3 : 2
  const rows = Math.max(2, Math.ceil(tiles.length / columns))
  const bottom = game ? 398 : 156
  const [before, after] = t('ui.call.ask_about', { title: '\n' }).split('\n')

  return (
    <>
      <div className="full dark" />
      <div style={{ color: '#fff' }}>
        <SignedInBar />
        <div className="abs rw" style={{ top: 'calc(var(--sb) + 4px)', left: 18, right: 18, height: 48 }}>
          <b className="g" style={{ fontSize: 20 }}>
            {call.name}
          </b>
          <span style={{ fontVariantNumeric: 'tabular-nums' }}>
            {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}
          </span>
        </div>
        {one ? (
          <>
            <div
              className={`tile ${voiceOf(others[0] ?? '')?.speaking ? 'sp' : ''}`}
              data-testid={others.length ? 'calls.person' : undefined}
              style={{ left: 10, right: 10, top: 'calc(var(--sb) + 58px)', bottom: 152 }}
            >
              {others.length ? (
                theirTile(others[0], theirs[0].video, 0, 120)
              ) : (
                <span className="full" style={{ display: 'grid', placeItems: 'center', alignContent: 'center', gap: 10 }}>
                  <Av name={call.name} size={120} />
                  <span>{t('ui.call.ringing')}</span>
                </span>
              )}
            </div>
            <div
              className={`tile ${voices.find((v) => v.mine)?.speaking ? 'sp' : ''}`}
              data-testid="calls.person"
              style={{ right: 22, bottom: 164, width: 100, height: 132 }}
            >
              {myTile}
            </div>
            {call.title && (
              <p
                className="abs"
                style={{ top: 'calc(var(--sb) + 70px)', left: 22, right: 22, background: '#0b120ed9', color: '#fff', borderRadius: 12, padding: '12px 14px', fontSize: 19 }}
              >
                {before}
                <b>{call.title.toLocaleLowerCase()}</b>
                {after}
              </p>
            )}
          </>
        ) : (
          <div
            className="abs"
            style={{
              left: 10,
              right: 10,
              top: 'calc(var(--sb) + 58px)',
              bottom,
              display: 'grid',
              gap: 8,
              gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
              gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))`,
            }}
          >
            {tiles.map((tile) => (
              <div
                key={tile.key}
                className={`tile ${tile.sp ? 'sp' : ''}`}
                data-testid={tile.person ? 'calls.person' : undefined}
                style={{ position: 'relative' }}
              >
                {tile.body}
              </div>
            ))}
          </div>
        )}
        {fake && (
          <p
            className="abs ct sm"
            data-testid="calls.fake-label"
            style={{ left: 10, right: 10, bottom: game ? 372 : 128, color: '#d5ddd7', fontSize: 13 }}
          >
            {t('calls.fake')}
          </p>
        )}
        {noCamera && (
          <p className="say" role="status">
            {t('ui.camera.unavailable')}
          </p>
        )}
        {blocked && (
          <button type="button" className="bt b2 abs" style={{ left: 40, bottom: 150, width: 'calc(100% - 80px)', color: '#15231b' }} onClick={() => media.current?.sound()}>
            {t('calls.sound')}
          </button>
        )}
        {game && <Hum others={others} onStop={() => setGame(false)} />}
        <div
          className="abs"
          style={{ left: 0, right: 0, bottom: 'max(24px, env(safe-area-inset-bottom))', padding: '0 14px', display: 'grid', gridTemplateColumns: `repeat(${one ? 3 : 4}, 1fr)` }}
        >
          <div>
            <button type="button" className={`cb ${muted ? 'off' : ''}`} aria-label={t('ui.call.mute')} aria-pressed={muted} onClick={mute}>
              {muted ? <I.mute /> : <I.mic />}
            </button>
            <p className="cl">{t(muted ? 'ui.call.muted' : 'ui.call.mute')}</p>
          </div>
          <div>
            <button type="button" className={`cb ${video ? '' : 'off'}`} aria-label={t('ui.call.video')} aria-pressed={video} onClick={() => turnCamera(!video)}>
              {video ? <I.vid /> : <I.novid />}
            </button>
            <p className="cl">{t('ui.call.video')}</p>
          </div>
          {!one && (
            <div>
              <button type="button" className={`cb ${game ? 'off' : ''}`} aria-label={t('ui.call.play_game')} aria-pressed={game} onClick={() => setGame(!game)}>
                <I.snd />
              </button>
              <p className="cl">{t('ui.call.game')}</p>
            </div>
          )}
          <div>
            <button type="button" className="cb" data-testid="calls.leave" style={{ background: '#c93c2b' }} aria-label={t('ui.call.leave_call')} onClick={onLeave}>
              <I.end />
            </button>
            <p className="cl">{t('ui.call.leave')}</p>
          </div>
        </div>
      </div>
    </>
  )
}

function Picture({ video, mirror }: { video: Video; mirror?: boolean }) {
  const ref = useRef<HTMLVideoElement>(null)
  useEffect(() => {
    const element = ref.current!
    video.track.attach(element)
    return () => void video.track.detach(element)
  }, [video.track])
  return <video ref={ref} autoPlay playsInline muted style={mirror ? { transform: 'scaleX(-1)' } : undefined} />
}

function Own({ stream }: { stream: MediaStream }) {
  const ref = useRef<HTMLVideoElement>(null)
  useEffect(() => {
    ref.current!.srcObject = stream
    void ref.current!.play().catch(() => {})
  }, [stream])
  return <video ref={ref} autoPlay playsInline muted style={{ transform: 'scaleX(-1)' }} />
}
