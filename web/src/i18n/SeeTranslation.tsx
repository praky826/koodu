/**
 * "See translation" under text written in another language (CONTRACTS 1).
 * This is the foundation's stub; T6 makes it work. The props and data attributes stay.
 */
export type TranslateKind = 'photo' | 'reply' | 'story' | 'elder'

export function SeeTranslation({ kind, id }: { kind: TranslateKind; id: string; lang?: string }) {
  return <span hidden data-testid="see-translation" data-kind={kind} data-id={id} />
}
