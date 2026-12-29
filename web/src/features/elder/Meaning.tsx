/** What was just said, in the visitor's own language. Only a demo's call has it. */
import type { Play } from './types'

type Lines = Play['lines']
const ORDER = ['sent', 'ask_message', 'ask_call', 'ask_time', 'consent_no', 'urgent', 'bye'] as const
const bare = (text: string) => text.replace(/[\s.।]+$/, '')

/** `reply`: a ready answer the visitor tapped, and what it means. */
export function meaning(call: Play, said: string, reply?: { text: string; means: string }): string {
  const under = call.subtitles
  if (!under) return ''
  const out: string[] = []
  if (said.includes(call.first_message)) out.push(under.first_message)
  if (call.news && said.includes(call.news)) out.push(under.news)
  const [before, after = ''] = call.lines.read_back.split('{message}')
  if (said.startsWith(before) && said.endsWith(after)) {
    const quoted = said.slice(before.length, said.length - after.length)
    const known =
      reply && bare(quoted) === bare(reply.text) ? reply.means
      : bare(quoted) === bare(call.lines.sample_reply) ? under.lines.sample_reply
      : quoted
    out.push(under.lines.read_back.replace('{message}', () => bare(known)))
  } else for (const key of ORDER) if (said.includes(call.lines[key])) out.push((under.lines as Lines)[key])
  return out.filter(Boolean).join(' ')
}

export function Meaning(props: { call: Play; said: string; reply?: { text: string; means: string } }) {
  const text = meaning(props.call, props.said, props.reply)
  return text ? <p className="elder-means" lang={props.call.subtitles!.lang} data-testid="elder.means">{text}</p> : null
}
