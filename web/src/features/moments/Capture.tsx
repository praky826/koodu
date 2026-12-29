/** The camera, or a photo from the phone. Nothing leaves the phone here. */
import { useEffect, useRef, useState } from 'react'
import { useT } from '../../i18n'
import { toast } from '../../ui'
import { I } from '../../ui/icons'
import { Hd } from '../../ui/screen'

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
    <label className={`moments-choose ${wide ? 'bt b1' : 'cam-side'}`} style={wide ? { flexDirection: 'row' } : undefined}>
      {wide ? <I.pic /> : <span className="rd"><I.pic /></span>}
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

  return (
    <>
      <div className="full dark" data-testid="photos.camera">
        <video ref={video} className="full" muted playsInline autoPlay hidden={camera === 'none'} onLoadedData={() => setCamera('ready')} />
      </div>
      <Hd over title={t('moments.take')} right={<button type="button" className="rd" aria-label={t('ui.camera.close')} onClick={onClose}><I.x /></button>} />
      {camera === 'none' ? (
        <div className="missing cam-none">
          <I.cam />
          <h2>{t('moments.no_camera')}</h2>
          <p role="status">{t('moments.no_camera_help')}</p>
          <Choose wide onFile={pick} />
          <button type="button" className="bt b3" onClick={() => setTurn(turn + 1)}>{t('moments.try_camera')}</button>
        </div>
      ) : (
        <div className="cam-foot">
          <div>
            <Choose onFile={pick} />
            <button type="button" className="shut" data-testid="photos.shutter" aria-label={t('moments.shutter')} disabled={camera !== 'ready'} onClick={() => void shoot()} />
            <button type="button" className="cam-side" aria-label={t('ui.camera.switch')} disabled={camera !== 'ready'} onClick={() => setFacing(facing === 'user' ? 'environment' : 'user')}>
              <span className="rd"><I.flip /></span>
            </button>
          </div>
          <p>{t('moments.not_sent_yet')}</p>
        </div>
      )}
    </>
  )
}
