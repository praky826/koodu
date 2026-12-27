/** Types for tulsi.js, the prototype's plant, copied unchanged. */
export type Pot = { g: number; stem: number; leaf: number; branch: number; wood: number }
export type Shape = { sa: number; ba: number; lf: number; wd: number; bl: number; ps: number; zm: number }
export type PlantPoints = {
  pots: Pot[]
  stage: number
  quiet: number
  today: { did: Record<string, number>; by?: string | null; together?: number; light?: number; dew?: number; wet?: number }
}
declare const Tulsi: {
  draw(ctx: CanvasRenderingContext2D, o: Record<string, unknown>): unknown
  scene(ctx: CanvasRenderingContext2D, o: Record<string, unknown>): unknown
  pot(...args: unknown[]): void
  kolam(...args: unknown[]): void
  petals(...args: unknown[]): void
  mood(a: string, b?: string, k?: number): unknown
  MOODS: Record<string, unknown>
  NAMES: string[]
  AT: number[]
  FULL: number
  PTS: Record<string, number>
  LEAN: Record<string, string>
  apply(state: PlantPoints, kind: string, who: string): [number, string][]
  shape(pot: Pot): Shape
  stageOf(points: number): number
  newPot(): Pot
  ease(x: number): number
  spring(x: number): number
  clamp(x: number, a?: number, b?: number): number
  mix(a: number, b: number, k: number): number
}
export default Tulsi
