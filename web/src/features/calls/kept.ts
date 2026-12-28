/**
 * What only this browser knows: the numbers of a grandparent and of people, so that one
 * tap rings them, and when
 * this person last talked with someone. The server must not store who was in a call, and never
 * sends a whole phone number.
 */
const TEL = 'koodu_tel_'
const RANG = 'koodu_rang_'

/** `of`: a grandparent's group, or a person's id. */
export const telOf = (of: string) => localStorage.getItem(TEL + of) ?? ''
export const keepTel = (of: string, number: string) => localStorage.setItem(TEL + of, number.replace(/[^\d+]/g, ''))
export const dropTel = (of: string) => localStorage.removeItem(TEL + of)

/** `key` is a person's id, or `elder <group>`. */
export const talked = (key: string) => localStorage.setItem(RANG + key, String(Date.now()))
export const lastTalked = (key: string) => Number(localStorage.getItem(RANG + key) ?? 0)

/** On sign-out: the next person here must not find them. */
export function clearKept() {
  Object.keys(localStorage)
    .filter((key) => key.startsWith(TEL) || key.startsWith(RANG))
    .forEach((key) => localStorage.removeItem(key))
}
