/** A ring made here, so there is no sound file. Silent where the browser does not allow it. */
export function startRinging(): () => void {
  let context: AudioContext
  try {
    context = new AudioContext()
  } catch {
    return () => {}
  }
  const beep = (delay: number) => {
    const tone = context.createOscillator()
    const volume = context.createGain()
    tone.frequency.value = 660
    volume.gain.value = 0.15
    tone.connect(volume).connect(context.destination)
    tone.start(context.currentTime + delay)
    tone.stop(context.currentTime + delay + 0.4)
  }
  const ring = () => {
    beep(0)
    beep(0.6)
    navigator.vibrate?.([400, 200, 400])
  }
  ring()
  const timer = setInterval(ring, 2500)
  return () => {
    clearInterval(timer)
    void context.close()
  }
}
