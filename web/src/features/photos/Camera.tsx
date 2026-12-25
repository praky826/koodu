/**
 * The camera. Tap sends an instant, holding 600 ms sends a snap. Without a camera there
 * is a picker, and the same shutter sends what was chosen.
 */
import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import type { Group } from '../../api'
import { useT } from '../../i18n'
import { useLoad } from '../../live'
import { Button, Header } from '../../ui'
import { send, type Shot } from './store'

const HOLD_MS = 600
const MAX_SIDE = 1280

/** A JPEG of the video frame or the chosen picture, no larger than the server keeps. */
function draw(source: CanvasImageSource, width: number, height: number): Promise<Blob | null> {
  const scale = Math.min(1, MAX_SIDE / Math.max(width, height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(width * scale)
  canvas.height = Math.round(height * scale)
  canvas.getContext('2d')!.drawImage(source, 0, 0, canvas.width, canvas.height)
  return new Promise((done) => canvas.toBlob(done, 'image/jpeg', 0.85))
}

export function Camera() {
  const t = useT()
  const navigate = useNavigate()
  const from = (useLocation().state as { from?: string } | null)?.from
  const [query] = useSearchParams()
  const ritual = query.get('ritual') === '1'
  const open = query.get('group') ?? undefined
  const { data: groups } = useLoad<Group[]>('/groups')
  const back = from ?? (open ? `/g/${open}` : '/')

  const video = useRef<HTMLVideoElement>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const [camera, setCamera] = useState<'starting' | 'ready' | 'none'>('starting')
  const [chosen, setChosen] = useState<{ file: File; url: string }>()
  const [caption, setCaption] = useState('')
  const [noReuse, setNoReuse] = useState(false)
  const [holding, setHolding] = useState(false)
  const [picking, setPicking] = useState<Omit<Shot, 'groupId'>>()

  useEffect(() => {
    let stream: MediaStream | undefined
    let gone = false
    const stop = () => stream?.getTracks().forEach((track) => track.stop())
    void (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })
        if (gone) return stop()
        video.current!.srcObject = stream
        await video.current!.play()
      } catch {
        if (!gone) setCamera('none')
      }
    })()
    return () => {
      gone = true
      stop()
      clearTimeout(timer.current)
    }
  }, [])

  useEffect(() => () => void (chosen && URL.revokeObjectURL(chosen.url)), [chosen])

  const deliver = (shot: Shot) => {
    send(shot)
    navigate(back, { replace: true })
  }

  const shoot = async (kind: Shot['kind']) => {
    let blob: Blob | null = null
    if (chosen) {
      // If the browser cannot read it, the server gets the file and decides.
      blob = await createImageBitmap(chosen.file)
        .then((picture) => draw(picture, picture.width, picture.height))
        .catch(() => chosen.file)
    } else if (video.current?.videoWidth) {
      blob = await draw(video.current, video.current.videoWidth, video.current.videoHeight)
    }
    if (!blob) return
    const shot = { blob, kind, caption: caption.trim(), noReuse }
    if (kind === 'instant') return deliver(shot)
    // At 4 pm the group is always asked for.
    if (!ritual && open && groups?.some((group) => group.id === open)) return deliver({ ...shot, groupId: open })
    setPicking(shot)
  }

  const release = () => {
    clearTimeout(timer.current)
    timer.current = undefined
    setHolding(false)
  }
  const ready = chosen !== undefined || camera === 'ready'

  return (
    <div className="photos-camera" data-testid="photos.camera">
      <Header title={t(ritual ? 'photos.chai' : 'photos.camera')} back={back} />
      {picking && (
        <div className="stack">
          <h2>{t('photos.pick')}</h2>
          {groups?.map((group) => (
            <Button key={group.id} data-testid="photos.pick-group" onClick={() => deliver({ ...picking, groupId: group.id })}>
              {group.name}
            </Button>
          ))}
          {groups?.length === 0 && <p>{t('photos.no_group')}</p>}
          <Button variant="ghost" onClick={() => setPicking(undefined)}>{t('core.back')}</Button>
        </div>
      )}
      {/* Kept mounted while picking, so the camera keeps running. */}
      <div className="stack" hidden={picking !== undefined}>
        <video ref={video} className="photos-view" muted playsInline hidden={camera === 'none'} onLoadedData={() => setCamera('ready')} />
        {camera === 'none' && (
          <>
            {chosen && <img className="photos-view" src={chosen.url} alt={t('photos.photo')} />}
            <label className="btn btn-ghost photos-choose">
              {t('photos.choose')}
              <input
                type="file"
                accept="image/*"
                data-testid="photos.picker"
                onChange={(event) => {
                  const file = event.target.files?.[0]
                  if (file) setChosen({ file, url: URL.createObjectURL(file) })
                }}
              />
            </label>
          </>
        )}
        <label>
          {t('photos.caption')}
          <input value={caption} maxLength={120} autoComplete="off" onChange={(event) => setCaption(event.target.value)} />
        </label>
        <button
          type="button"
          className={`photos-shutter ${holding ? 'holding' : ''}`}
          data-testid="photos.shutter"
          aria-label={t('photos.shutter')}
          disabled={!ready}
          onPointerDown={(event) => {
            if (event.button) return
            setHolding(true)
            timer.current = setTimeout(() => {
              release()
              void shoot('snap')
            }, HOLD_MS)
          }}
          onPointerUp={() => {
            if (!timer.current) return
            release()
            void shoot('instant')
          }}
          onPointerLeave={release}
          onPointerCancel={release}
          onContextMenu={(event) => event.preventDefault()}
          // A keyboard press has no pointer: Shift sends a snap.
          onClick={(event) => event.detail === 0 && void shoot(event.shiftKey ? 'snap' : 'instant')}
        />
        <p className="hint">{t('photos.shutter')}</p>
        <p>{t('photos.seen_once')}</p>
        <label className="tick">
          <input type="checkbox" checked={noReuse} onChange={(event) => setNoReuse(event.target.checked)} />
          <span>{t('photos.no_reuse')}</span>
        </label>
        {ritual && (
          <Button variant="ghost" onClick={() => navigate('/', { replace: true })}>{t('photos.skip')}</Button>
        )}
      </div>
    </div>
  )
}
