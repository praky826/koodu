/**
 * The call on this phone. Until somebody is there it rings, and nothing on the screen changes its
 * place when they come: the red button stands in the middle from the first second. With LiveKit
 * there is sound and video; without it portraits stand in, and a label says so (R26).
 */
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useMe } from '../../auth'
import { useT } from '../../i18n'
import { I } from '../../ui/icons'
import { useNear } from '../../ui/people'
import { Av } from '../../ui/screen'
import type { Media, Video, Voice } from './livekit'
import { Ringing, Round, SampleCall } from './Ringing'
import type { Joined } from './types'

/** The prototype's rhythm of who is speaking, where nobody can be heard. */
const RHYTHM = [0, 2, 0, 9]

type Props = { call: Joined; onCancel: () => void; onLeave: () => void; onFail: () => void }

export function Live({ call, onCancel, onLeave, onFail }: Props) {
  const t = useT()
  const me = useMe()
  const one = call.kind === 'person'
  const fake = call.mode === 'fake'
  /** The first moment: it can still be called off, and no camera or microphone is on yet. */
  const early = call.phase === 'ringing'

  const [videos, setVideos] = useState<Video[]>([])
  const [voices, setVoices] = useState<Voice[]>([])
  const [blocked, setBlocked] = useState(false)
  const [muted, setMuted] = useState(false)
  const [video, setVideo] = useState(true)
  const [own, setOwn] = useState<MediaStream>()
  const [noCamera, setNoCamera] = useState(false)
  const [seconds, setSeconds] = useState(0)
  const media = useRef<Media>(undefined)
  const wanted = useRef({ mic: true, camera: true })
  const gone = useRef(false)
  const fail = useRef(onFail)
  fail.current = onFail

  useEffect(() => {
    const { url, token } = call
    if (early || call.mode !== 'livekit' || !url || !token) return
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
  }, [early, call.mode, call.url, call.token])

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
  const alone = !others.length && !free.length
  // The clock counts from when somebody was there.
  useEffect(() => {
    if (alone) return
    const began = Date.now()
    const timer = setInterval(() => setSeconds(Math.floor((Date.now() - began) / 1000)), 500)
    return () => clearInterval(timer)
  }, [alone])
  const speaking = fake && !one ? RHYTHM[Math.floor(seconds / 2.2) % 4] : -1
  const near = useNear()
  /** The server lists names; the face is found by it, if one person here has it. */
  const idOf = (name: string) => {
    if (one) return call.id
    const found = Object.keys(near).filter((id) => near[id].name === name && near[id].groups.includes(call.id))
    return found.length === 1 ? found[0] : undefined
  }
  const voiceOf = (name: string) => voices.find((v) => !v.mine && v.name === name)

  const myVideo = videos.find((v) => v.mine)
  const picture = !video ? null : own ? <Own stream={own} /> : myVideo ? <Picture video={myVideo} mirror /> : null
  const myTile = (
    <>
      {picture ?? (
        <span className="full tile-face">
          <Av id={me.id} name={t('ui.common.you')} size={60} />
          {!one && !noCamera && <button type="button" className="chip" onClick={() => void useCamera()}>{t('ui.call.use_camera')}</button>}
        </span>
      )}
      <span className="nm">
        {muted && <I.mute />}
        {t('ui.common.you')}
      </span>
    </>
  )

  const theirTile = (name: string, shown: Video | undefined, size: number): ReactNode => (
    <>
      {shown ? <Picture video={shown} /> : <span className="full tile-face"><Av id={idOf(name)} name={name} size={size} /></span>}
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
      body: theirTile(name, shown, 88),
    })),
    ...free.map((shown) => ({ key: shown.id, person: false, sp: false, body: <Picture video={shown} /> })),
    { key: 'me', person: true, sp: !!voices.find((v) => v.mine)?.speaking, body: myTile },
  ]
  const columns = tiles.length > 8 ? 3 : tiles.length > 2 ? 2 : 1
  const rows = Math.ceil(tiles.length / columns)
  const meTile = (
    <div className={`tile call-me ${voices.find((v) => v.mine)?.speaking ? 'sp' : ''}`} data-testid="calls.person">{myTile}</div>
  )

  return (
    <div className="call-page">
      {!alone && (
        <div className="call-top">
          <h1 className="g">{call.name}</h1>
          <span>{Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}</span>
        </div>
      )}
      <div className="call-stage">
        {alone ? (
          <>
            <Ringing kind={call.kind} id={call.id} name={call.name} members={call.members} line={t('ui.call.ringing')} asks title={call.title} />
            {!early && picture && meTile}
          </>
        ) : one ? (
          <>
            <div className={`tile call-them ${voiceOf(others[0] ?? '')?.speaking ? 'sp' : ''}`} data-testid="calls.person">
              {theirTile(others[0] ?? call.name, theirs[0]?.video ?? free[0], 168)}
            </div>
            {meTile}
            {call.title && <p className="call-title">{t('ui.call.ask_about', { title: call.title })}</p>}
          </>
        ) : (
          <div className="call-tiles" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))` }}>
            {tiles.map((tile) => (
              <div key={tile.key} className={`tile ${tile.sp ? 'sp' : ''}`} data-testid={tile.person ? 'calls.person' : undefined}>{tile.body}</div>
            ))}
          </div>
        )}
      </div>
      <SampleCall fake={fake} />
      {noCamera && <p className="call-note" role="status">{t('ui.camera.unavailable')}</p>}
      {blocked && <button type="button" className="bt b2" onClick={() => media.current?.sound()}><I.snd />{t('calls.sound')}</button>}
      <div className="call-do">
        {early ? <span /> : (
          <Round colour={muted ? 'off' : ''} label={t('ui.call.mute')} word={t(muted ? 'ui.call.muted' : 'ui.call.mute')} pressed={muted} icon={muted ? <I.mute /> : <I.mic />} onClick={mute} />
        )}
        {early ? (
          <Round key="end" colour="end" size={76} label={t('ui.call.cancel_call')} word={t('ui.call.cancel')} icon={<I.end />} onClick={onCancel} />
        ) : (
          <Round key="end" colour="end" size={76} testid="calls.leave" label={t('ui.call.leave_call')} word={t('ui.call.leave')} icon={<I.end />} onClick={onLeave} />
        )}
        {early ? <span /> : (
          <Round colour={video ? '' : 'off'} label={t('ui.call.video')} word={t('ui.call.video')} pressed={video} icon={video ? <I.vid /> : <I.novid />} onClick={() => turnCamera(!video)} />
        )}
      </div>
    </div>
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
