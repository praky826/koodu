/**
 * One answer from the microphone: it starts when they speak and ends at a pause. Gives a
 * 16 kHz mono WAV, so its length (and so its price) is exact, or null for silence.
 */
const RATE = 16000
const PAUSE_S = 1.3 // quiet this long after speech ends the answer
const WAIT_S = 8 // nothing said by now is silence
const MOST_S = 25
const FLOOR = 0.015 // below this it is never speech

export type Listening = { done: Promise<Blob | null>; finish: () => void; cancel: () => void }

export async function listen(): Promise<Listening> {
  // Echo cancelling would remove a call's sound that arrives through a virtual cable.
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: false, noiseSuppression: true, autoGainControl: true },
  })
  const context = new AudioContext({ sampleRate: RATE })
  const source = context.createMediaStreamSource(stream)
  const tap = context.createScriptProcessor(2048, 1, 1)
  const parts: Float32Array[] = []
  let noise = 1
  let total = 0
  let spoke = false
  let quiet = 0
  let ended = false
  let settle: (clip: Blob | null) => void
  const done = new Promise<Blob | null>((resolve) => (settle = resolve))

  const stop = (clip: () => Blob | null) => {
    if (ended) return
    ended = true
    tap.disconnect()
    source.disconnect()
    stream.getTracks().forEach((track) => track.stop())
    void context.close()
    settle(clip())
  }
  const finish = () => stop(() => (parts.length ? wav(parts, context.sampleRate) : null))

  tap.onaudioprocess = (event) => {
    const frame = new Float32Array(event.inputBuffer.getChannelData(0))
    const seconds = frame.length / context.sampleRate
    const loudness = Math.sqrt(frame.reduce((sum, x) => sum + x * x, 0) / frame.length)
    noise = Math.min(noise, loudness)
    const speech = loudness > Math.max(FLOOR, noise * 3)
    parts.push(frame)
    total += seconds
    quiet = speech ? 0 : quiet + seconds
    spoke ||= speech
    // Keep only a little of the quiet before they start.
    if (!spoke && parts.length > 4) parts.shift()
    if (spoke && quiet >= PAUSE_S) finish()
    else if (!spoke && total >= WAIT_S) stop(() => null)
    else if (total >= MOST_S) finish()
  }
  source.connect(tap)
  tap.connect(context.destination)
  return { done, finish, cancel: () => stop(() => null) }
}

function wav(parts: Float32Array[], rate: number): Blob {
  const length = parts.reduce((sum, part) => sum + part.length, 0)
  const view = new DataView(new ArrayBuffer(44 + length * 2))
  const word = (at: number, text: string) => [...text].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)))
  word(0, 'RIFF')
  view.setUint32(4, 36 + length * 2, true)
  word(8, 'WAVEfmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true) // PCM
  view.setUint16(22, 1, true) // mono
  view.setUint32(24, rate, true)
  view.setUint32(28, rate * 2, true)
  view.setUint16(32, 2, true)
  view.setUint16(34, 16, true)
  word(36, 'data')
  view.setUint32(40, length * 2, true)
  let at = 44
  for (const part of parts)
    for (const x of part) {
      view.setInt16(at, Math.max(-1, Math.min(1, x)) * 0x7fff, true)
      at += 2
    }
  return new Blob([view.buffer], { type: 'audio/wav' })
}
