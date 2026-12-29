/**
 * Records my own microphone in a call I agreed to be recorded in, and sends it piece by piece,
 * cut where I pause. Silence is not sent, and nothing is taken while I am muted.
 */
import { api } from '../../api'
import { fileName, TYPES } from '../../ui/recorder'

const LONGEST = 28 // seconds; the server takes 30
const SHORTEST = 4
const PAUSE = 0.8
const SPEECH = 0.3 // seconds of sound before a piece is worth sending
const QUIET = 0.012

export type Tape = { mute(is: boolean): void; stop(): void }

export function tape(groupId: string, id: string, stream: MediaStream, muted: boolean): Tape {
  const path = `/groups/${groupId}/call/tape/${id}`
  const context = new AudioContext()
  void context.resume()
  const meter = context.createAnalyser()
  meter.fftSize = 1024
  context.createMediaStreamSource(stream).connect(meter)
  const wave = new Float32Array(meter.fftSize)
  const mimeType = TYPES.find((type) => MediaRecorder.isTypeSupported(type))

  let sending: Promise<unknown> = Promise.resolve()
  let now: { recorder: MediaRecorder; began: number; spoke: number; quiet: number; keep: boolean } | undefined
  let over = false

  const send = (blob: Blob, seconds: number, began: number) => {
    const again = async (tries: number): Promise<void> => {
      const form = new FormData()
      form.set('audio', blob, fileName(blob))
      form.set('len_s', String(seconds))
      form.set('ago_s', String((performance.now() - began) / 1000))
      try {
        await api('POST', `${path}/piece`, form)
      } catch {
        if (tries) await new Promise((go) => setTimeout(go, 2000)).then(() => again(tries - 1))
      }
    }
    sending = sending.then(() => again(1))
  }
  const start = () => {
    const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined)
    const piece = { recorder, began: performance.now(), spoke: 0, quiet: 0, keep: false }
    recorder.ondataavailable = ({ data }) => {
      const seconds = Math.min(30, Math.max(0.1, (performance.now() - piece.began) / 1000))
      if (piece.keep && data.size) send(data, seconds, piece.began)
    }
    recorder.start()
    now = piece
  }
  const cut = (next: boolean) => {
    const last = now
    now = undefined
    if (next) start()
    if (!last) return
    last.keep = last.spoke >= SPEECH
    if (last.recorder.state !== 'inactive') last.recorder.stop()
  }

  const timer = setInterval(() => {
    if (!now) return
    meter.getFloatTimeDomainData(wave)
    const loud = Math.sqrt(wave.reduce((sum, x) => sum + x * x, 0) / wave.length) > QUIET
    if (loud) now.spoke += 0.1
    now.quiet = loud ? 0 : now.quiet + 0.1
    const seconds = (performance.now() - now.began) / 1000
    if (seconds >= LONGEST || (seconds >= SHORTEST && now.quiet >= PAUSE)) cut(true)
  }, 100)

  if (!muted) start()
  return {
    mute(is) {
      if (!over && is === !!now) cut(!is)
    },
    stop() {
      if (over) return
      over = true
      clearInterval(timer)
      cut(false)
      // The last piece arrives a moment after the recorder stops.
      setTimeout(() => {
        stream.getTracks().forEach((track) => track.stop())
        void context.close()
        void sending.then(() => api('POST', `${path}/done`)).catch(() => {})
      }, 500)
    },
  }
}
