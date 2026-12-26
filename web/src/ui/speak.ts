/** The browser's own voice, for while there is no server voice. */
export function speak(text: string, lang: string, { rate = 1, done = () => {} } = {}) {
  const synth = window.speechSynthesis
  if (!synth) return
  synth.cancel()
  const line = new SpeechSynthesisUtterance(text)
  line.lang = `${lang === 'od' ? 'or' : lang}-IN` // browsers call Odia `or`
  line.rate = rate
  line.onend = line.onerror = done
  synth.speak(line)
}

export const hush = () => window.speechSynthesis?.cancel()
