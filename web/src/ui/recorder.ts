/**
 * A short voice recording from the microphone.
 *
 *   const rec = await record({ maxS: 5, onTick: (s) => s >= 5 && finish() })
 *   const { blob, seconds } = await rec.stop()   // or rec.cancel()
 *
 * `onTick` gets the seconds so far, several times a second, ending at `maxS`. Recording
 * halts by itself there; stop() then returns what was taken. Rejects when there is no
 * microphone or it is refused. The tracks are always stopped.
 */

// Chrome and Firefox take WebM, Safari MP4.
export const TYPES = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus']

export type Recording = {
  stop(): Promise<{ blob: Blob; seconds: number }>
  cancel(): void
}

/** A file name the server accepts: it goes by the ending. */
export const fileName = (blob: Blob, name = 'voice') =>
  `${name}.${blob.type.includes('mp4') ? 'mp4' : blob.type.includes('ogg') ? 'ogg' : 'webm'}`

export async function record({ maxS, onTick }: { maxS: number; onTick?: (seconds: number) => void }): Promise<Recording> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
  const release = () => stream.getTracks().forEach((track) => track.stop())
  const parts: Blob[] = []
  let recorder: MediaRecorder
  try {
    const mimeType = TYPES.find((type) => MediaRecorder.isTypeSupported(type))
    recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined)
    recorder.ondataavailable = (event) => {
      if (event.data.size) parts.push(event.data)
    }
  } catch (problem) {
    release()
    throw problem
  }

  let timer: ReturnType<typeof setInterval> | undefined
  let ended = 0
  const done = new Promise<void>((resolve) => {
    recorder.onstop = () => resolve()
    recorder.onerror = () => resolve()
  }).then(() => {
    clearInterval(timer)
    release()
  })
  const halt = () => {
    clearInterval(timer)
    ended ||= performance.now()
    if (recorder.state !== 'inactive') recorder.stop()
    release()
  }

  try {
    recorder.start()
  } catch (problem) {
    release()
    throw problem
  }
  const began = performance.now()
  timer = setInterval(() => {
    const seconds = Math.min(maxS, (performance.now() - began) / 1000)
    if (seconds >= maxS) halt()
    onTick?.(seconds)
  }, 200)

  return {
    async stop() {
      halt()
      await done
      const type = recorder.mimeType || parts[0]?.type || 'audio/webm'
      const seconds = Math.min(maxS, Math.max(0.1, (ended - began) / 1000))
      return { blob: new Blob(parts, { type }), seconds }
    },
    cancel: halt,
  }
}
