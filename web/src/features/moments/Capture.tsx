/** The camera, or a photo from the phone. Nothing leaves the phone here. */
import { useEffect, useRef, useState } from 'react'
import { useMe } from '../../auth'
import { useT } from '../../i18n'
import { toast } from '../../ui'
import { I } from '../../ui/icons'
import ours from '../../../../content/demo/rangoli.webp'

const MAX_SIDE = 1280

/** A JPEG no larger than the server keeps. */
function draw(source: CanvasImageSource, width: number, height: number): Promise<Blob | null> {
  const scale = Math.min(1, MAX_SIDE / Math.max(width, height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(width * scale)
  canvas.height = Math.round(height * scale)
  canvas.getContext('2d')!.drawImage(source, 0, 0, canvas.width, canvas.height)
  return new Promise((done) => canvas.toBlob(done, 'image/jpeg', 0.85))
}

function Choose({ onFile, wide }: { onFile: (file: File) => void; wide?: boolean }) {
  const t = useT()
  return (
    <label className={`photos-choose ${wide ? 'bt b1' : 'moments-pick'}`} style={wide ? { flexDirection: 'row' } : undefined}>
      <I.pic />
      {t(wide ? 'moments.choose' : 'moments.gallery')}
      <input
        type="file"
        accept="image/*"
        aria-label={t('moments.choose')}
        data-testid="photos.picker"
        onChange={(event) => {
          const file = event.target.files?.[0]
          event.target.value = ''
          if (file) onFile(file)
        }}
      />
    </label>
  )
}

export function Capture({ onTaken, onClose }: { onTaken: (photo: Blob) => void; onClose: () => void }) {
  const t = useT()
  const { is_demo } = useMe()
  const video = useRef<HTMLVideoElement>(null)
  const busy = useRef(false)
  const [camera, setCamera] = useState<'starting' | 'ready' | 'none'>('starting')
  const [facing, setFacing] = useState<'environment' | 'user'>('environment')
  const [turn, setTurn] = useState(0)

  useEffect(() => {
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
  }, [facing, turn])

  const shoot = async () => {
    const view = video.current
    if (busy.current || !view?.videoWidth) return
    busy.current = true
    const photo = await draw(view, view.videoWidth, view.videoHeight)
    busy.current = false
    if (photo) onTaken(photo)
  }
  const pick = (file: File) =>
    createImageBitmap(file)
      .then((picture) => draw(picture, picture.width, picture.height))
      .then(
        (photo) => onTaken(photo ?? file),
        () => toast(t('moments.bad_photo')),
      )

  /** In the demo there is a picture ready, for someone with no camera or nothing to show. */
  const sample = (className: string) =>
    is_demo && (
      <button type="button" className={className} data-testid="demo.photo"
        onClick={() => void fetch(ours).then((r) => r.blob()).then((blob) => pick(new File([blob], 'photo')))}>
        <I.pic />
        {t('demo.photo')}
      </button>
    )

  return (
    <>
      <div className="full dark" data-testid="photos.camera">
        <video ref={video} className="full" muted playsInline autoPlay hidden={camera === 'none'} onLoadedData={() => setCamera('ready')} />
        <div className="shade" />
      </div>
      <div className="hd">
        <button type="button" className="rd" aria-label={t('ui.camera.close')} onClick={onClose}>
          <I.x />
        </button>
        <h2 className="g ct">{t('moments.take')}</h2>
        {camera === 'ready' ? (
          <button type="button" className="rd" aria-label={t('ui.camera.switch')} onClick={() => setFacing(facing === 'user' ? 'environment' : 'user')}>
            <I.flip />
          </button>
        ) : (
          <span style={{ width: 52 }} />
        )}
      </div>
      {camera === 'none' ? (
        <div className="abs ct st" style={{ left: 24, right: 24, top: '28%' }}>
          <span className="tl" style={{ margin: '0 auto' }}>
            <I.cam />
          </span>
          <h2>{t('moments.no_camera')}</h2>
          <p role="status">{t('moments.no_camera_help')}</p>
          {sample('bt b1')}
          <Choose wide onFile={pick} />
          <button type="button" className="bt b3" onClick={() => setTurn(turn + 1)}>
            {t('moments.try_camera')}
          </button>
        </div>
      ) : (
        <div className="abs moments-shoot">
          <Choose onFile={pick} />
          <div className="ct">
            <button
              type="button"
              className="shut"
              data-testid="photos.shutter"
              aria-label={t('moments.shutter')}
              disabled={camera !== 'ready'}
              onClick={() => void shoot()}
            />
          </div>
          {sample('moments-pick') || <span />}
          <p className="ct sm">{t('moments.not_sent_yet')}</p>
        </div>
      )}
    </>
  )
}
