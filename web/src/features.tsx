/**
 * Web features are found here, so no shared file is edited (CONTRACTS 1).
 * A feature is web/src/features/<name>/index.tsx exporting `routes` and optionally `slots`.
 */
import type { ComponentType } from 'react'

export type RouteDef = { path: string; Component: ComponentType; public?: boolean }
export type SlotDef = { order: number; Component: ComponentType<any> }
export type SlotName =
  | 'welcome'
  | 'home'
  | 'group'
  | 'snaps'
  | 'member'
  | 'content_menu'
  | 'settings'
  | 'overlay'
  | 'bar'
type FeatureModule = { routes?: RouteDef[]; slots?: Partial<Record<SlotName, SlotDef>> }

const modules = import.meta.glob<FeatureModule>('./features/*/index.tsx', { eager: true })
const features = Object.entries(modules).map(([path, module]) => ({
  name: path.split('/')[2],
  ...module,
}))

export const featureRoutes: RouteDef[] = features.flatMap((feature) => feature.routes ?? [])

export const hasRoute = (path: string) => featureRoutes.some((route) => route.path === path)

export const fills = (feature: string, slot: SlotName) =>
  features.some((f) => f.name === feature && f.slots?.[slot])

/** Draws every feature's part for this slot, in order. An unfilled slot renders nothing. */
export function Slot({ name, ...props }: { name: SlotName; [prop: string]: unknown }) {
  return (
    <>
      {features
        .flatMap((f) => (f.slots?.[name] ? [{ feature: f.name, ...f.slots[name]! }] : []))
        .sort((a, b) => a.order - b.order)
        .map(({ feature, Component }) => (
          <Component key={feature} {...props} />
        ))}
    </>
  )
}
