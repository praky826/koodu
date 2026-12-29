/** The language this phone is set to, if it is one of ours. Only offered, never chosen for anybody. */
import type { Language } from '../../i18n/server'

export const phoneLanguage = (ours: Language[] = []) => {
  for (const tag of navigator.languages ?? [navigator.language]) {
    const code = tag.split('-')[0]
    const one = ours.find((l) => l.code === (code === 'or' ? 'od' : code))
    if (one) return one
  }
}
