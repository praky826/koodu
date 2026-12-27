/** How features talk in the browser (CONTRACTS 1). An event nobody listens to does nothing. */
export type BusEvents = {
  photo_sent: { kind?: 'snap' | 'instant'; group_id?: string }
  open_camera: { ritual?: boolean; group_id?: string }
  open_call: { group_id: string }
  open_wrapped: { group_id: string }
  /** The group screen, if it is showing this group, plays what the contact does to the plant. */
  /** A group call began or ended: the plant waits with its growth until the call is over. */
  plant_hold: { group_id: string; hold: boolean }
  contact: { group_id: string; kind: 'snap' | 'instant' | 'task' | 'call' | 'elder' | 'moment' | 'memory' | 'quest' | 'game' | 'round' }
}

const listeners: { [K in keyof BusEvents]?: Set<(payload: BusEvents[K]) => void> } = {}

export function emit<K extends keyof BusEvents>(name: K, payload: BusEvents[K]) {
  listeners[name]?.forEach((listener) => listener(payload))
}

/** Returns the function that stops listening, so it fits useEffect. */
export function on<K extends keyof BusEvents>(name: K, listener: (payload: BusEvents[K]) => void) {
  const set = (listeners[name] ??= new Set() as never) as Set<typeof listener>
  set.add(listener)
  return () => {
    set.delete(listener)
  }
}
