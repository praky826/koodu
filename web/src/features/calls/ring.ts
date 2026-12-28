/** Ring one person. `group`: a courtyard both are in, whose plant is shown after the call. */
export type Ringing = { id: string; name: string; title?: string; group?: string }

export const ringPerson = (detail: Ringing) => window.dispatchEvent(new CustomEvent('koodu:call-person', { detail }))
