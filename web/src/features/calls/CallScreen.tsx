/**
 * Who is in the call now. With LiveKit there is also sound and video; without it, a
 * label says so (R26).
 */
import { useEffect, useRef, useState } from 'react'
import type { Group } from '../../api'
import { useMe } from '../../auth'
import { useT } from '../../i18n'
import { Button } from '../../ui'
import type { Media, Video } from './livekit'
import { reopen, useModal } from './useModal'

export type Joined = {
  group: Group
  mode: 'fake' | 'livekit'
  url?: string
  token?: string
  present: string[]
}

type Props = { call: Joined; onLeave: () => void; onFail: () => void }

export function CallScreen({ call, onLeave, onFail }: Props) {
  const t = useT()
  const me = useMe()
  const ref = useModal()
  const [videos, setVideos] = useState<Video[]>([])
  const [muted, setMuted] = useState<Media>()
  const fail = useRef(onFail)
  fail.current = onFail

  useEffect(() => {
    const { url, token } = call
    if (call.mode !== 'livekit' || !url || !token) return
    let media: Media | undefined
    let over = false
    import('./livekit')
      .then((livekit) => {
        if (over) return
        media = livekit.open(url, token, {
          videos: setVideos,
          blocked: (is) => setMuted(is ? media : undefined),
          lost: () => fail.current(),
        })
      })
      .catch(() => fail.current())
    return () => {
      over = true
      media?.close()
    }
  }, [call.mode, call.url, call.token])

  // Names come from the server's list, which leaves out blocked people. A picture goes
  // on the tile with its name; any other picture gets a tile without one.
  const free = [...videos]
  const tiles = call.present.map((name) => {
    const i = free.findIndex((v) => (v.mine ? name === (me.name || me.handle) : v.name === name))
    return { name, video: i < 0 ? undefined : free.splice(i, 1)[0] }
  })

  return (
    <dialog
      ref={ref}
      className="calls-full"
      aria-label={call.group.name}
      data-testid="calls.screen"
      onCancel={(event) => event.preventDefault()}
      onClose={reopen(ref)}
    >
      <div className="calls-body">
        <h2>{call.group.name}</h2>
        {call.mode === 'fake' && (
          <p className="calls-label" data-testid="calls.fake-label">{t('calls.fake')}</p>
        )}
        <ul className="calls-people">
          {tiles.map(({ name, video }, i) => (
            <li key={`${name}-${i}`} className="calls-person" data-testid="calls.person">
              {video ? <Picture video={video} /> : <span className="calls-face" aria-hidden="true">{[...name][0]}</span>}
              <span>{name}</span>
            </li>
          ))}
          {free.map((video) => (
            <li key={video.id} className="calls-person">
              <Picture video={video} />
            </li>
          ))}
        </ul>
        <div className="calls-actions">
          {muted && <Button className="calls-quiet" onClick={() => muted.sound()}>{t('calls.sound')}</Button>}
          <Button variant="cta" data-testid="calls.leave" onClick={onLeave}>{t('calls.leave')}</Button>
        </div>
      </div>
    </dialog>
  )
}

function Picture({ video }: { video: Video }) {
  const ref = useRef<HTMLVideoElement>(null)
  useEffect(() => {
    const element = ref.current!
    video.track.attach(element)
    return () => void video.track.detach(element)
  }, [video.track])
  return <video ref={ref} autoPlay playsInline muted />
}
