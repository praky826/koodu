/**
 * Screen text. `const t = useT()` then t('core.join', { name }).
 * A missing or damaged translation shows English, never a blank or a key.
 */
import { useSyncExternalStore } from 'react'
import { english, type Catalogue } from './merge'

const KEY = 'koodu_lang'
const RTL = ['ur', 'ks', 'sd'] // only once a catalogue in Arabic script is loaded
const files = import.meta.glob<Catalogue>(['./*.json', '!./strings.en.json'], { import: 'default' })

let lang = localStorage.getItem(KEY) || 'en'
let catalogue: Catalogue = {}
let version = 0
const listeners = new Set<() => void>()

const placeholders = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort().join()

export function t(key: string, vars: Record<string, string | number> = {}): string {
  const source = english[key] ?? ''
  let text = catalogue[key] || source
  if (placeholders(text) !== placeholders(source)) text = source
  return text.replace(/\{(\w+)\}/g, (match, name) => String(vars[name] ?? match))
}

export const getLang = () => lang
/** Empty until a language has been chosen. */
export const chosenLang = () => localStorage.getItem(KEY) ?? ''

async function load(code: string) {
  const file = files[`./${code}.json`]
  const loaded = file ? await file() : {}
  if (code !== lang) return
  catalogue = loaded
  document.documentElement.lang = code === 'od' ? 'or' : code
  document.documentElement.dir = RTL.includes(code) && `./${code}.json` in files ? 'rtl' : 'ltr'
  version += 1
  listeners.forEach((listener) => listener())
}

export async function setLang(code: string) {
  lang = code
  localStorage.setItem(KEY, code)
  await load(code)
}

void load(lang)

export function useT() {
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => version,
  )
  return t
}
