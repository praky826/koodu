/**
 * The tulsi of reference/prototype.html, built from code. No ids or gradients, so it can
 * be drawn many times on a page. It takes the stage (0 to 4) and the progress towards
 * the next one (0 to 1), nothing else about how the plant grows.
 */
const f1 = (n: number) => +n.toFixed(1)
const RAD = Math.PI / 180

const [LEAF, HALF] = (() => {
  const n = 7
  const w = (t: number) => 33 * Math.sin(Math.PI * Math.pow(t, 0.72))
  const y = (t: number) => f1(-100 * t)
  let r = ''
  let l = ''
  for (let i = 1; i <= n; i++) {
    const a = (i - 0.5) / n
    const b = i / n
    r += `Q${f1(w(a) + 5)} ${y(a)} ${f1(w(b))} ${y(b)}`
  }
  for (let i = n - 1; i >= 0; i--) {
    const a = (i + 0.5) / n
    const b = i / n
    l += `Q${f1(-w(a) - 5)} ${y(a)} ${f1(-w(b))} ${y(b)}`
  }
  return ['M0 0' + r + l + 'Z', 'M0 0' + r + 'Z']
})()
const VEIN = 'M0 6V-92M0-14L20-32M0-14L-20-32M0-34L22-54M0-34L-22-54M0-55L16-72M0-55L-16-72'
const TONE = [
  ['#4c8a45', '#3a7239', '#a9cf8a'],
  ['#67a24d', '#528b41', '#c3dfa0'],
  ['#90c263', '#79ad50', '#dcefb9'],
]

function leafAt(x: number, y: number, a: number, len: number, k: number, thin: number, d: number) {
  const c = TONE[k]
  const s = len / 100
  return `<g transform="translate(${f1(x)} ${f1(y)}) rotate(${f1(a)}) scale(${(s * thin).toFixed(3)} ${s.toFixed(3)})"><g class="lf" style="--d:${d.toFixed(2)}s"><path d="${LEAF}" fill="${c[0]}"/><path d="${HALF}" fill="${c[1]}"/><path d="${VEIN}" stroke="${c[2]}" stroke-width="3" fill="none" opacity=".75"/></g></g>`
}

function spike(x: number, y: number, a: number, len: number) {
  let s = `<path d="M0 0V${-len}" stroke="#7d4a63" stroke-width="1.6" stroke-linecap="round"/>`
  const n = Math.round(len / 5.5)
  for (let j = 0; j < n; j++) {
    const v = f1(-5 - (j * (len - 4)) / n)
    const r = 3.9 * (1 - (0.55 * j) / n)
    for (const d of [-1, 1])
      s += `<circle cx="${f1(d * r * 1.35)}" cy="${f1(v - 1)}" r="${f1(r)}" fill="#b685d3"/><circle cx="${f1(d * r * 0.7)}" cy="${f1(v + 1)}" r="${f1(r * 0.62)}" fill="#7b3f74"/>`
    s += `<circle cy="${f1(v - 1)}" r="${f1(r * 0.8)}" fill="#e6cdf3"/>`
  }
  return `<g transform="translate(${f1(x)} ${f1(y)}) rotate(${f1(a)})"><g class="lf" style="--d:.9s">${s}</g></g>`
}

type Sprig = {
  d?: number
  from?: number
  taper?: number
  odd?: number
  tone?: number
  main?: boolean
  stem?: string
  w?: number
  flower?: number
}

// one stem that curves up to the light, with leaves in crossed pairs like a real tulsi
function sprig(x: number, y: number, a: number, len: number, pairs: number, size: number, o: Sprig = {}) {
  const dir = (t: number) => [Math.sin(t * RAD), -Math.cos(t * RAD)]
  const b = a * 0.3
  const [p, q] = dir(a)
  const [u, v] = dir(b)
  const cx = x + p * len * 0.5
  const cy = y + q * len * 0.5
  const ex = cx + u * len * 0.5
  const ey = cy + v * len * 0.5
  const at = (f: number) => [
    (1 - f) ** 2 * x + 2 * f * (1 - f) * cx + f * f * ex,
    (1 - f) ** 2 * y + 2 * f * (1 - f) * cy + f * f * ey,
  ]
  let back = ''
  let front = ''
  const d0 = o.d || 0
  const f0 = o.from || 0.3
  for (let i = 0; i < pairs; i++) {
    const f = f0 + (1 - f0) * (i / pairs)
    const [lx, ly] = at(f)
    const t = a + (b - a) * f
    const s = size * (1 - ((o.taper || 0.42) * i) / pairs)
    const side = (i + (o.odd || 0)) % 2 === 0
    const g = d0 + f * 0.5
    for (const d of [-1, 1]) {
      if (side) back += leafAt(lx, ly, t + d * (84 - 22 * f), s, o.tone ?? (i > pairs * 0.6 ? 1 : 0), 1, g)
      else front += leafAt(lx, ly, t + d * (48 - 8 * f), s * 0.8, o.tone ?? 1, 0.82, g)
    }
  }
  for (const d of [-1, 1]) front += leafAt(ex, ey, b + d * 30, size * 0.5, 2, 0.9, d0 + 0.6)
  return `<g class="${o.main ? '' : 'br'}" style="transform-origin:${f1(x)}px ${f1(y)}px"><path d="M${f1(x)} ${f1(y)}Q${f1(cx)} ${f1(cy)} ${f1(ex)} ${f1(ey)}" stroke="${o.stem || '#80566a'}" stroke-width="${o.w || 2.2}" stroke-linecap="round" fill="none"/>${back}${o.flower ? spike(ex, ey, b, o.flower) : ''}${front}</g>`
}

const POT = `<ellipse cx="100" cy="233" rx="58" ry="5" fill="#5a2a1a" opacity=".18"/><path d="M52 184H148C147 206 141 222 134 231Q100 236 66 231C59 222 53 206 52 184Z" fill="#c9603c"/><path d="M118 184H148C147 206 141 222 134 231Q126 233 116 233Q124 210 118 184Z" fill="#a94a2e"/><path d="M60 192Q62 210 70 224" stroke="#e59271" stroke-width="4" stroke-linecap="round" fill="none"/><path d="M57 206q7.2-9 14.4 0t14.4 0 14.4 0 14.4 0 14.4 0 14.4 0" stroke="#fff0dc" stroke-width="2.2" fill="none" stroke-linecap="round"/><g fill="#fff0dc"><circle cx="78" cy="217" r="1.9"/><circle cx="92.5" cy="217" r="1.9"/><circle cx="107.5" cy="217" r="1.9"/><circle cx="122" cy="217" r="1.9"/></g><rect x="45" y="171" width="110" height="17" rx="7" fill="#d9724b"/><path d="M120 171H148a7 7 0 0 1 7 7v3a7 7 0 0 1-7 7H118Q124 180 120 171Z" fill="#b9553a"/><ellipse cx="100" cy="173.5" rx="47" ry="6.5" fill="#4a2c22"/><path d="M62 173Q100 160 138 173Q100 180 62 173Z" fill="#62402f"/>`

function growth(stage: number, progress: number) {
  const k = stage === 4 ? 1 : progress
  const X = 100
  const Y = 169
  let s = ''
  if (stage === 0) {
    const h = progress * 17.5
    if (progress > 0)
      s =
        `<path d="M100 164C99 ${f1(160 - h * 0.6)} 98 ${f1(156 - h)} ${f1(103 + h * 0.3)} ${f1(155 - h)}" stroke="#a7cc74" stroke-width="4" stroke-linecap="round" fill="none"/>` +
        leafAt(103 + h * 0.3, 155 - h, 70, 7 + h * 0.8, 2, 1.2, 0.2) +
        leafAt(103 + h * 0.3, 155 - h, 20, 5 + h * 0.6, 2, 1.1, 0.3)
    s += `<ellipse cx="98" cy="164" rx="13" ry="9" fill="#8a4f2c" transform="rotate(-14 98 164)"/><path d="M89 161Q96 155 105 158" stroke="#c98d5a" stroke-width="2.5" stroke-linecap="round" fill="none"/><path d="M74 171Q100 164 126 171Q100 177 74 171Z" fill="#62402f"/>`
  } else if (stage === 1) {
    const h = 34 + k * 20
    s =
      leafAt(X, Y - h * 0.45, -78, 20, 2, 1.5, 0.1) +
      leafAt(X, Y - h * 0.45, 78, 20, 2, 1.5, 0.1) +
      sprig(X, Y, 3, h, 1, 30 + k * 5, { main: true, from: 0.92, stem: '#86ad5c', w: 3.4, tone: 1 })
  } else if (stage === 2) {
    const h = 82 + k * 18
    for (const [f, d, l] of [[0.3, -1, 30], [0.36, 1, 28]])
      s += sprig(X, Y - h * f, d * 52, l + k * 12, 1, 22, { from: 0.7, d: 0.2 })
    s += sprig(X, Y, 2, h, 4, 37, { main: true, from: 0.24, w: 4, taper: 0.3 })
  } else {
    const h = stage === 4 ? 106 : 98 + k * 10
    const e = stage === 4 ? 1 : 0.86 + k * 0.12
    const branches = [[0.1, -1, 72, 56], [0.14, 1, 72, 58], [0.3, -1, 64, 68], [0.35, 1, 62, 68], [0.52, -1, 50, 62], [0.57, 1, 48, 60]]
    branches.forEach(([f, d, a, l], i) => {
      s += sprig(X, Y - h * f, d * a, l * e, 3, 30 * e, {
        odd: i % 2,
        from: 0.3,
        d: 0.1 + f * 0.5,
        flower: stage === 4 ? 26 + (i % 3) * 3 : undefined,
        w: 2.6,
      })
    })
    s += sprig(X, Y, 1, h, 5, 36, { main: true, from: 0.24, w: 5, taper: 0.32, flower: stage === 4 ? 38 : undefined })
  }
  return s
}

/** The SVG's view box and its inside. A thumbnail is cropped closer while the plant is small. */
export function drawPlant(stage: number, progress: number, thumb = false) {
  const box =
    thumb && stage < 2
      ? '32 104 136 136'
      : stage === 4
        ? '4 4 192 236'
        : stage === 3
          ? '4 28 192 212'
          : thumb
            ? '22 56 156 184'
            : '0 20 200 220'
  return { box, html: `${POT}<g class="sw">${growth(stage, progress)}</g>` }
}
