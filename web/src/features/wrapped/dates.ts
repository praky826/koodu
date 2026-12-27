import { getLang } from '../../i18n'

/** "20 to 26 December", in the reader's language, from two instants. */
export function span(from: string, to: string) {
  const format = new Intl.DateTimeFormat(`${getLang() === 'od' ? 'or' : getLang()}-IN`, { day: 'numeric', month: 'long' })
  return format.formatRange(new Date(from), new Date(to))
}

const DAY = 24 * 60 * 60 * 1000
/** The same from the week_start alone. A week runs from one Saturday to the next. */
export const spanOf = (weekStart: string, soFar = false) => {
  const start = new Date(`${weekStart}T12:00:00`)
  return span(start.toISOString(), new Date(soFar ? Math.max(Date.now(), start.getTime()) : start.getTime() + 7 * DAY).toISOString())
}
