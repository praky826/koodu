/**
 * The plant under a finger: the bush leans away from a touch, follows it sideways, springs
 * back when let go and drops a few leaves. The pot gives a small hop. It lives in this
 * browser only: nothing is sent, saved or counted.
 */
const SVG = 'http://www.w3.org/2000/svg'
const MID = 48 // the middle of a pot, in the drawing's own pixels
const REACH = 46 // how far from the stem a touch is still felt
const MOST = 20 // degrees
const LEAVES = ['#35963f', '#5fb23c', '#96cc45', '#1f7a48']

/** `poke` is the push away from where the finger first landed. */
type Spring = { at: number; speed: number; to: number; poke: number }
type Point = { x: number; y: number }

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/** Listens on a courtyard's svg. Returns what stops it. */
export function touchPlant(svg: SVGSVGElement) {
  const springs: Spring[] = []
  let finger: { id: number; from: Point; last: Point } | null = null
  let frame = 0
  let then = 0

  // Looked up each time: the drawing is replaced whenever the plant grows.
  const pots = () => [...svg.querySelectorAll<SVGGElement>('.grow')]
  const bushOf = (pot: Element) => pot.querySelector<SVGGElement>('.bush')
  const within = (pot: SVGGElement, event: PointerEvent): Point => {
    const place = (pot.parentNode as SVGGElement).getScreenCTM()
    return place ? new DOMPoint(event.clientX, event.clientY).matrixTransform(place.inverse()) : { x: 1e6, y: 0 }
  }

  /** Where each bush wants to be with the finger there. */
  function aim(event: PointerEvent, landed = false) {
    pots().forEach((pot, i) => {
      const { x } = within(pot, event)
      const from = x - MID
      const near = Math.max(0, 1 - Math.abs(from) / REACH)
      const pull = finger ? (event.clientX - finger.from.x) / 5 : 0
      springs[i] ??= { at: 0, speed: 0, to: 0, poke: 0 }
      if (landed) springs[i].poke = -from * near * 0.9
      const lean = springs[i].poke + pull * (Math.abs(from) < REACH * 1.6 ? 1 : 0.25)
      springs[i].to = Math.max(-MOST, Math.min(MOST, lean))
    })
  }

  function step(now: number) {
    const dt = Math.min(0.032, (now - then) / 1000)
    then = now
    let moving = finger !== null
    const bushes = pots().map(bushOf)
    springs.forEach((s, i) => {
      s.speed += ((s.to - s.at) * 190 - s.speed * 7) * dt
      s.at += s.speed * dt
      if (Math.abs(s.at - s.to) > 0.05 || Math.abs(s.speed) > 0.5) moving = true
      else if (!finger) s.at = s.speed = 0
      if (bushes[i]) bushes[i].style.transform = s.at ? `skewX(${(-s.at).toFixed(2)}deg)` : ''
    })
    frame = moving ? requestAnimationFrame(step) : 0
  }
  const run = () => {
    if (frame || still()) return
    then = performance.now()
    frame = requestAnimationFrame(step)
  }

  /** The bush or the pot at this point, if it is on one. */
  function hit(event: PointerEvent) {
    for (const pot of pots()) {
      const at = within(pot, event)
      const bush = bushOf(pot)
      const foot = Number(bush?.dataset.foot)
      if (Math.abs(at.x - MID) < 21 && at.y >= foot && at.y < 114) return { pot, at, leaves: false }
      if (bush && Math.abs(at.x - MID) < 36 && at.y > 0 && at.y < foot) return { pot, at, leaves: true }
    }
    return null
  }

  function shed(pot: SVGGElement, at: Point, count: number) {
    if (still() || svg.querySelectorAll('.touch-leaf').length > 24) return
    for (let i = 0; i < count; i++) {
      const leaf = document.createElementNS(SVG, 'rect')
      const size = i % 2 ? '1' : '2'
      const around = (spread: number) => Math.round((Math.random() - 0.5) * spread)
      const set = { x: Math.round(at.x) + around(14), y: Math.round(at.y) + around(10), width: '2', height: size, fill: LEAVES[i % 4], class: 'touch-leaf' }
      for (const [name, value] of Object.entries(set)) leaf.setAttribute(name, String(value))
      leaf.style.setProperty('--drift', `${around(24)}px`)
      leaf.addEventListener('animationend', () => leaf.remove())
      pot.parentNode!.appendChild(leaf)
    }
  }

  function down(event: PointerEvent) {
    if (finger || event.button > 0) return
    const touched = hit(event)
    if (!touched) return
    const point = { x: event.clientX, y: event.clientY }
    finger = { id: event.pointerId, from: point, last: point }
    svg.setPointerCapture(event.pointerId)
    svg.classList.add('touched')
    navigator.vibrate?.(10) // iPhones have none
    if (touched.leaves) {
      aim(event, true)
      for (const spring of springs) spring.speed += spring.to < 0 ? -50 : 50 // felt even in the very middle
      shed(touched.pot, touched.at, 5)
    } else if (!still())
      touched.pot.animate([{ translate: '0 0' }, { translate: '0 -3px' }, { translate: '0 0' }, { translate: '0 -1px' }, { translate: '0 0' }], { duration: 340, easing: 'steps(8)' })
    run()
  }

  function move(event: PointerEvent) {
    if (event.pointerId !== finger?.id) return
    aim(event)
    if (Math.hypot(event.clientX - finger.last.x, event.clientY - finger.last.y) < 26) return
    finger.last = { x: event.clientX, y: event.clientY }
    const touched = hit(event)
    if (touched?.leaves) shed(touched.pot, touched.at, 2)
  }

  function up(event: PointerEvent) {
    if (event.pointerId !== finger?.id) return
    finger = null
    svg.classList.remove('touched')
    for (const s of springs) s.to = s.poke = 0
    run()
  }

  svg.classList.add('touchable')
  const stop = new AbortController()
  const { signal } = stop
  svg.addEventListener('pointerdown', down, { signal })
  svg.addEventListener('pointermove', move, { signal })
  svg.addEventListener('pointerup', up, { signal })
  svg.addEventListener('pointercancel', up, { signal }) // the page began to scroll
  return () => {
    stop.abort()
    cancelAnimationFrame(frame)
  }
}
