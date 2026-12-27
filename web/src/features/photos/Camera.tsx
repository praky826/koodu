/**
 * The camera and the snap's review. Tap sends an instant to every group, holding 600 ms
 * takes a snap for one. Without a camera there is a picker, and the same shutter works on
 * what was chosen.
 */
import { useEffect, useRef, useState, type MouseEvent } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { api, type Group } from '../../api'
import { useT } from '../../i18n'
import { useLoad } from '../../live'
import { I } from '../../ui/icons'
import { Review } from './Review'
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

const noReuse = () => localStorage.getItem('koodu_no_reuse') === '1'

export function Camera() {
  const t = useT()
  const navigate = useNavigate()
  const from = (useLocation().state as { from?: string } | null)?.from
  const [query] = useSearchParams()
  const open = query.get('group') ?? undefined
  const { data: groups } = useLoad<Group[]>('/groups')
  const back = from ?? (open ? `/g/${open}` : '/')

  const video = useRef<HTMLVideoElement>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const held = useRef(false)
  const busy = useRef(false)
  const [camera, setCamera] = useState<'starting' | 'ready' | 'none'>('starting')
  const [facing, setFacing] = useState<'environment' | 'user'>('environment')
  const [chosen, setChosen] = useState<{ file: File; url: string }>()
  const [holding, setHolding] = useState(false)
  const [snap, setSnap] = useState<Blob>()

  const reviewing = snap !== undefined
  useEffect(() => {
    if (reviewing) return // the camera rests while the snap is looked at
    let stream: MediaStream | undefined
    let gone = false
    const stop = () => stream?.getTracks().forEach((track) => track.stop())
    setCamera('starting')
    void (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing, width: { ideal: 1280 } } })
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
    }
  }, [facing, reviewing])

  useEffect(() => () => void (chosen && URL.revokeObjectURL(chosen.url)), [chosen])

  // Letting go anywhere ends the hold.
  useEffect(() => {
    const lift = () => {
      clearTimeout(timer.current)
      setHolding(false)
    }
    addEventListener('pointerup', lift)
    addEventListener('pointercancel', lift)
    return () => {
      removeEventListener('pointerup', lift)
      removeEventListener('pointercancel', lift)
      clearTimeout(timer.current)
    }
  }, [])

  const take = async (): Promise<Blob | null> => {
    if (chosen)
      // If the browser cannot read it, the server gets the file and decides.
      return createImageBitmap(chosen.file)
        .then((picture) => draw(picture, picture.width, picture.height))
        .catch(() => chosen.file)
    const view = video.current
    return view?.videoWidth ? draw(view, view.videoWidth, view.videoHeight) : null
  }

  /** To every group at once, then to the group, where Undo waits. */
  const instant = async () => {
    if (busy.current) return
    busy.current = true
    const blob = await take()
    const list = groups ?? (await api<Group[]>('GET', '/groups').catch(() => [] as Group[]))
    busy.current = false
    if (!blob) return
    const landing = (list.find((group) => group.id === open) ?? list[0])?.id
    send({ blob, kind: 'instant', landing, noReuse: noReuse() })
    navigate(landing ? `/g/${landing}` : '/', { replace: true })
  }
  const review = async () => {
    const blob = await take()
    if (blob) setSnap(blob)
  }

  const sendSnap = (groupId: string, voice: Shot['voice']) => {
    send({ blob: snap!, kind: 'snap', groupId, voice, noReuse: noReuse() })
    navigate(`/g/${groupId}`, { replace: true, state: { contact: 'snap' } })
  }

  if (snap) return <Review photo={snap} groups={groups} preselected={open} onAgain={() => setSnap(undefined)} onSend={sendSnap} />

  const press = (event: MouseEvent) => {
    if (held.current) return void (held.current = false)
    // A keyboard press has no pointer: Shift sends a snap.
    void (event.detail === 0 && event.shiftKey ? review() : instant())
  }
  const ready = chosen !== undefined || camera === 'ready'

  return (
    <>
      <div className="full dark" data-testid="photos.camera">
        <video ref={video} className="full" muted playsInline autoPlay hidden={camera === 'none'} onLoadedData={() => setCamera('ready')} />
        {camera === 'none' && chosen && <img className="full" src={chosen.url} alt={t('ui.review.alt')} />}
        <div className="shade" />
      </div>
      {camera === 'none' && (
        <div className="abs ct" style={{ left: 20, right: 20, top: '40%', zIndex: 2 }}>
          <label className="bt b2 photos-choose" style={{ color: '#15231b', flexDirection: 'row' }}>
            <I.pic />
            {t('ui.camera.choose')}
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
        </div>
      )}
      <div style={{ color: '#fff' }}>
        <div className="hd">
          <button type="button" className="rd" aria-label={t('ui.camera.close')} onClick={() => navigate(back)}>
            <I.back />
          </button>
          <span className="g" />
          {camera === 'ready' && (
            <button type="button" className="rd" aria-label={t('ui.camera.switch')} onClick={() => setFacing(facing === 'user' ? 'environment' : 'user')}>
              <I.flip />
            </button>
          )}
        </div>
        <div className="abs ct" style={{ left: 20, right: 20, bottom: 'max(42px, env(safe-area-inset-bottom))' }}>
          <p style={{ color: '#fff', fontSize: 20, fontWeight: 600, marginBottom: 18 }}>{t('ui.camera.title')}</p>
          <button
            type="button"
            className={`shut ${holding ? 'hold' : ''}`}
            data-testid="photos.shutter"
            aria-label={t('ui.camera.shutter')}
            disabled={!ready}
            onPointerDown={(event) => {
              if (event.button) return
              held.current = false
              setHolding(true)
              timer.current = setTimeout(() => {
                held.current = true
                setHolding(false)
                void review()
              }, HOLD_MS)
            }}
            onContextMenu={(event) => event.preventDefault()}
            onClick={press}
          />
          <p style={{ color: '#fff', fontSize: 17, marginTop: 16 }}>{t('ui.camera.hint')}</p>
          <p role="status" style={{ marginTop: 18, minHeight: 52, color: '#fff' }}>
            {camera === 'none' ? t('ui.camera.unavailable') : ''}
          </p>
        </div>
      </div>
    </>
  )
}
