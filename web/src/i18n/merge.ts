/** The same keys server/koodu/i18n.py builds from content/ (CONTRACTS 10). */
import elder from '../../../content/elder.en.json'
import notifications from '../../../content/notifications.en.json'
import questions from '../../../content/questions.en.json'
import tasks from '../../../content/tasks.en.json'
import wrapped from '../../../content/wrapped.en.json'
import core from './strings.en.json'

export type Catalogue = Record<string, string>

const featureStrings = import.meta.glob<Catalogue>('../features/*/strings.en.json', {
  eager: true,
  import: 'default',
})

function contentKeys(): Catalogue {
  const out: Catalogue = {}
  for (const [kind, variants] of Object.entries(notifications)) {
    if (kind.startsWith('_')) continue
    for (const v of variants as { id: string; title: string; body: string }[]) {
      out[`notif.${v.id}.title`] = v.title
      out[`notif.${v.id}.body`] = v.body
    }
  }
  for (const [kind, list] of Object.entries(tasks)) {
    if (kind.startsWith('_')) continue
    for (const task of list as { id: string; title: string; hint: string }[]) {
      out[`task.${task.id}.title`] = task.title
      out[`task.${task.id}.hint`] = task.hint
    }
  }
  for (const q of questions.questions) out[`question.${q.id}`] = q.text
  for (const [key, text] of Object.entries(elder)) {
    if (!key.startsWith('_')) out[`elder.${key}`] = text
  }
  for (const title of wrapped.titles) out[`wrapped_title.${title.id}`] = title.text
  return out
}

export const english: Catalogue = Object.assign(contentKeys(), core, ...Object.values(featureStrings))
