/**
 * Moves a plant as if it were soft: a swipe sets it swaying, a tap sends light up it, it sways in the
 * breeze and grow from one day into the next. Each picture comes in two layers (tools/plants),
 * and only the leaves are ever moved: the pot, its stool and its shadows are drawn where they are.
 */
import type { ContactKind } from '../../tulsi'

const VERTEX = `attribute vec2 at; varying vec2 p;
void main() { p = vec2(at.x * .5 + .5, .5 - at.y * .5); gl_Position = vec4(at, 0., 1.); }`

const FRAGMENT = `precision highp float;
varying vec2 p;
uniform sampler2D wasPot, wasPlant, nowPot, nowPlant;
uniform float grown, lean, push, lift, time, gust, high;
uniform vec3 waves; // seconds since each tap, or less than 0
const float SOIL = .605;

vec4 plant(sampler2D day, vec2 q) {
  return q.x < 0. || q.x > 1. || q.y < 0. || q.y > 1. ? vec4(0.) : texture2D(day, q);
}
void main() {
  float up = max(0., SOIL - p.y), down = max(0., p.y - SOIL);
  // The tip of a small plant moves less than that of a tall one, but it does move.
  float reach = pow(up / high, 1.35) * (.2 + 1.25 * high) + down * .75;
  float sway = sin(time * 1.25 + p.x * 3.) * .011 + sin(time * 2.1 + p.y * 9. + p.x * 5.) * .004;
  float rustle = sin(time * 17. + p.x * 60. + p.y * 45.) * .0035 * gust;
  vec2 move = vec2((lean + sway * (1. + gust)) * reach + rustle * smoothstep(0., .1, up + down), abs(lean) * reach * .25);
  // A swipe bends it like a stem: nothing at the soil, most at the tip.
  float r = min(up / high, 1.15);
  move.x += push * (max(high, .2) * r * r * (.095 + .063 * r) + down * .07) * 1.25;
  // A tap sends light up from the soil, and the leaves rise as it passes.
  float h = (up + down) / high, light = 0.;
  for (int i = 0; i < 3; i++) {
    float t = i == 0 ? waves.x : i == 1 ? waves.y : waves.z;
    float d = h - t * .62;
    if (t >= 0.) light += exp(-d * d / .018) * exp(-t * .55);
  }
  light = min(light, 1.) * smoothstep(0., .04, up + down);
  move += vec2((p.x - .5) * .11, -.024) * light;
  vec2 q = p - move;
  float tall = 1. + lift;
  vec2 a = vec2(q.x, SOIL + (q.y - SOIL) / (tall * (1. + .035 * grown)));
  vec2 b = vec2(.5 + (q.x - .5) / mix(.97, 1., grown), SOIL + (q.y - SOIL) / (tall * mix(.95, 1., grown)));
  // The new day comes in over the old one, which then goes: never half of both.
  vec4 fresh = plant(nowPlant, b) * smoothstep(0., .6, grown);
  vec4 leaves = fresh + plant(wasPlant, a) * (1. - smoothstep(.45, 1., grown)) * (1. - fresh.a);
  leaves.rgb = mix(leaves.rgb, vec3(.89, .98, .67) * leaves.a, light * .55);
  gl_FragColor = leaves + mix(texture2D(wasPot, p), texture2D(nowPot, p), grown) * (1. - leaves.a);
}`

/** A value on a spring: it goes to where it is sent, past it, and settles. */
class Spring {
  at = 0
  speed = 0
  to = 0
  constructor(private stiff: number, private drag: number) {}
  step(dt: number) {
    this.speed += ((this.to - this.at) * this.stiff - this.speed * this.drag) * dt
    this.at += this.speed * dt
  }
}

/** One day of a plant. On day 1 there is a pot and no leaf yet. */
export type Layers = { pot: HTMLImageElement; plant?: HTMLImageElement }
const TEXTURES = ['wasPot', 'wasPlant', 'nowPot', 'nowPlant'] as const

/** How solid a picture is at each point, on a small grid. */
const GRID = { w: 240, h: 300 }
function solid(image?: HTMLImageElement) {
  const page = document.createElement('canvas')
  page.width = GRID.w
  page.height = GRID.h
  const pen = page.getContext('2d', { willReadFrequently: true })
  if (image) pen?.drawImage(image, 0, 0, GRID.w, GRID.h)
  const data = pen?.getImageData(0, 0, GRID.w, GRID.h).data
  return (x: number, y: number) =>
    x < 0 || y < 0 || x >= GRID.w || y >= GRID.h || !data ? 0 : data[(y * GRID.w + x) * 4 + 3] / 255
}

const held = (v: number, most: number) => Math.max(-most, Math.min(most, v))

export class Alive {
  private gl: WebGLRenderingContext
  private spots: Record<string, WebGLUniformLocation | null> = {}
  private pictures: Record<(typeof TEXTURES)[number], WebGLTexture>
  private leafAt = solid()
  private potAt = solid()
  private lean = new Spring(42, 2.6)
  private lift = new Spring(90, 6)
  private push = new Spring(46, 3.6) // how hard it has been swiped: soft, and slow to settle
  private taps: number[] = [] // when
  private gust = 0
  private grown = 1
  private high = 0.3
  private growMs = 0
  private done?: () => void
  private frame = 0
  private last = 0
  private time = Math.random() * 20
  private timers = new Set<ReturnType<typeof setTimeout>>()
  private over = false

  /** Throws when the browser cannot draw this way; then the picture is shown as it is. */
  constructor(private canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: false })
    if (!gl) throw new Error('no webgl')
    this.gl = gl
    const program = gl.createProgram()!
    for (const [type, text] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
      const shader = gl.createShader(type)!
      gl.shaderSource(shader, text)
      gl.compileShader(shader)
      gl.attachShader(program, shader)
    }
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) ?? 'shader')
    gl.useProgram(program)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
    gl.enableVertexAttribArray(gl.getAttribLocation(program, 'at'))
    gl.vertexAttribPointer(gl.getAttribLocation(program, 'at'), 2, gl.FLOAT, false, 0, 0)
    for (const name of [...TEXTURES, 'grown', 'lean', 'push', 'lift', 'time', 'gust', 'high', 'waves'])
      this.spots[name] = gl.getUniformLocation(program, name)
    this.pictures = { wasPot: this.blank(), wasPlant: this.blank(), nowPot: this.blank(), nowPlant: this.blank() }
  }

  private blank() {
    const gl = this.gl
    const made = gl.createTexture()!
    gl.bindTexture(gl.TEXTURE_2D, made)
    for (const [what, how] of [
      [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
      [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
      [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
      [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
    ]) gl.texParameteri(gl.TEXTURE_2D, what, how)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4))
    return made
  }

  private fill(into: 'nowPot' | 'nowPlant', image?: HTMLImageElement) {
    const gl = this.gl
    gl.bindTexture(gl.TEXTURE_2D, this.pictures[into])
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 1)
    if (image) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image)
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4))
  }

  /** Grows from the picture there is into this one. `high` is how far it stands above the soil. */
  show({ pot, plant }: Layers, high: number, ms: number) {
    if (this.over) return Promise.resolve()
    this.done?.()
    this.high = Math.max(0.07, high)
    const { wasPot, wasPlant, nowPot, nowPlant } = this.pictures
    this.pictures = { wasPot: nowPot, wasPlant: nowPlant, nowPot: wasPot, nowPlant: wasPlant }
    this.fill('nowPot', pot)
    this.fill('nowPlant', plant)
    this.leafAt = solid(plant)
    this.potAt = solid(pot)
    this.grown = ms ? 0 : 1
    this.growMs = ms
    if (!this.frame) this.frame = requestAnimationFrame(this.draw)
    return ms ? new Promise<void>((done) => (this.done = done)) : Promise.resolve()
  }

  private draw = (ms: number) => {
    const gl = this.gl
    const dt = Math.min(0.05, (ms - (this.last || ms)) / 1000)
    this.last = ms
    this.time += dt
    // Small steps keep the springs steady when frames are slow.
    for (let n = 0; n < 4; n++) [this.lean, this.lift, this.push].forEach((spring) => spring.step(dt / 4))
    this.gust *= Math.exp(-dt * 1.5)
    if (this.grown < 1) {
      this.grown = Math.min(1, this.grown + (dt * 1000) / this.growMs)
      if (this.grown === 1) {
        this.done?.()
        this.done = undefined
      }
    }
    TEXTURES.forEach((name, n) => {
      gl.activeTexture(gl.TEXTURE0 + n)
      gl.bindTexture(gl.TEXTURE_2D, this.pictures[name])
      gl.uniform1i(this.spots[name], n)
    })
    const k = this.grown
    gl.uniform1f(this.spots.grown, k * k * (3 - 2 * k))
    gl.uniform1f(this.spots.lean, held(this.lean.at, 0.45))
    gl.uniform1f(this.spots.lift, held(this.lift.at, 0.12))
    gl.uniform1f(this.spots.time, this.time)
    gl.uniform1f(this.spots.gust, this.gust)
    gl.uniform1f(this.spots.high, this.high)
    gl.uniform1f(this.spots.push, held(this.push.at, 1.7))
    const ago = (n: number) => (n < this.taps.length ? this.time - this.taps[n] : -1)
    gl.uniform3f(this.spots.waves, ago(0), ago(1), ago(2))
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    this.frame = requestAnimationFrame(this.draw)
  }

  // --- what it feels. Places are parts of the picture, 0 to 1 from its top left.

  /** Whether this place is the pot or what it stands on, with no leaf hanging over it. */
  isPot(x: number, y: number) {
    const [cx, cy] = [Math.round(x * GRID.w - 0.5), Math.round(y * GRID.h - 0.5)]
    return this.potAt(cx, cy) > 0.5 && this.leafAt(cx, cy) <= 0.35
  }

  /** A finger moving sideways: `dx` of it, on a screen 390 wide. */
  swipe(dx: number) {
    this.push.speed += held(dx, 40) * 0.085
    this.gust = Math.min(1.6, this.gust + Math.abs(dx) * 0.004)
  }

  /** A tap: light runs up the plant. */
  tap() {
    this.taps = [...this.taps.slice(-2), this.time]
  }

  /** The air moves: when the screen opens, and when somebody does something. */
  breath(strength = 1) {
    this.lean.speed += 0.5 * strength
    this.gust = Math.min(1.6, this.gust + 0.7 * strength)
  }

  private later(ms: number, run: () => void) {
    const timer = setTimeout(() => {
      this.timers.delete(timer)
      run()
    }, ms)
    this.timers.add(timer)
  }

  /** Each kind of contact moves it in its own way, together with what the stage shows. */
  feel(kind: ContactKind) {
    if (kind === 'quest' || kind === 'task') {
      // Water falls on it: it ducks under the drops, then stands up taller.
      for (const ms of [450, 800, 1150]) this.later(ms, () => ((this.lift.speed -= 0.45), (this.gust += 0.4)))
      this.later(1700, () => (this.lift.speed += 0.9))
    } else if (kind === 'call') {
      // It dances.
      for (const n of [0, 1, 2, 3, 4]) this.later(n * 480, () => ((this.lean.speed += n % 2 ? -1.5 : 1.5), (this.lift.speed += 0.35)))
    } else if (kind === 'memory' || kind === 'elder') {
      // It draws one long breath.
      this.lift.to = 0.05
      this.later(1500, () => (this.lift.to = 0))
    } else {
      // It leans into the light.
      this.lean.to = -0.16
      this.lift.to = 0.04
      this.later(1500, () => ((this.lean.to = 0), (this.lift.to = 0), (this.gust += 0.5)))
    }
  }

  end() {
    this.over = true
    this.done?.()
    cancelAnimationFrame(this.frame)
    this.timers.forEach(clearTimeout)
    this.gl.getExtension('WEBGL_lose_context')?.loseContext()
  }
}
