/**
 * The opening screen: the logo draws itself, with "Built by Inverted FullStack" below. The
 * picture is in index.html. The app loads behind it, and it goes as soon as the app is ready.
 *
 * Only a fresh start at the front page waits for the drawing to finish; a tap skips it. A
 * refresh, an invite or a notification never waits, and sees the logo only if loading is slow.
 */
import { calmNow } from './ui/motion'

const SEEN = 'koodu_opened' // for this tab
const DRAWN = 1500 // the last letter is in at 1300
const STILL = 700
const SLOW = 400
const FADE = 220

let until = 0 // on the page's own clock, which starts at 0

export function startSplash() {
  const splash = document.getElementById('splash')
  if (!splash) return
  if (location.pathname === '/' && !sessionStorage.getItem(SEEN)) {
    until = calmNow() ? STILL : DRAWN
    const first = performance.getEntriesByName('first-paint')[0]?.startTime ?? performance.now()
    until += first
  } else {
    splash.classList.add('quick')
    setTimeout(() => splash.classList.remove('quick'), SLOW)
  }
  sessionStorage.setItem(SEEN, '1')
}

/** The app is ready. */
export function liftSplash() {
  const splash = document.getElementById('splash')
  if (!splash) return
  const go = () => {
    splash.classList.add('gone')
    setTimeout(() => splash.remove(), FADE)
  }
  const timer = setTimeout(go, Math.max(0, until - performance.now()))
  splash.addEventListener('pointerdown', () => {
    clearTimeout(timer)
    go()
  }, { once: true })
}
