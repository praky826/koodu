/** A small sheet of pixels to paint on, handed to the page as a PNG. */
export type RGB = readonly [number, number, number]

export const hex = (s: string): RGB => {
  const n = parseInt(s.slice(1), 16)
  return [n >> 16, (n >> 8) & 255, n & 255]
}

/** The same numbers every time, so a plant looks the same on every phone and every visit. */
export function dice(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export class Pixels {
  private data: Uint8ClampedArray<ArrayBuffer>
  readonly w: number
  readonly h: number

  constructor(w: number, h: number) {
    this.w = w
    this.h = h
    this.data = new Uint8ClampedArray(w * h * 4)
  }

  /** `alpha` mixes with what is there; an empty pixel takes it as its own opacity. */
  set(x: number, y: number, c: RGB, alpha = 1) {
    x = Math.round(x)
    y = Math.round(y)
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return
    const i = (y * this.w + x) * 4
    const mix = this.data[i + 3] ? alpha : 1
    for (let k = 0; k < 3; k++) this.data[i + k] += (c[k] - this.data[i + k]) * mix
    this.data[i + 3] = Math.max(this.data[i + 3], alpha * 255)
  }

  row(x0: number, x1: number, y: number, c: RGB, alpha = 1) {
    for (let x = Math.round(x0); x <= Math.round(x1); x++) this.set(x, y, c, alpha)
  }

  line(x0: number, y0: number, x1: number, y1: number, c: RGB) {
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))))
    for (let i = 0; i <= n; i++) this.set(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, c)
  }

  /** Rows `top` to `bottom` (not included) as a data URL. */
  url(top = 0, bottom = this.h) {
    const canvas = document.createElement('canvas')
    canvas.width = this.w
    canvas.height = bottom - top
    const rows = this.data.slice(top * this.w * 4, bottom * this.w * 4)
    canvas.getContext('2d')!.putImageData(new ImageData(rows, this.w, bottom - top), 0, 0)
    return canvas.toDataURL()
  }
}
