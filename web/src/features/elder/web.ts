/**
 * `web` mode: a real voice session with the agent, on this device (docs.sarvam.ai
 * voice-agents/deploy/sdks/web, read 26 Dec 2026). The Sarvam key stays on our server:
 * the SDK asks /api/voice/ for a one-use address and we add the key there. The ids in
 * the config only make up that path; the server has the real ones.
 */
import type { Play } from './types'

export type Turn = { role: 'user' | 'bot'; text: string }
export type Session = { stop: () => Promise<void> }

export async function start(call: Play, onTurn: (turn: Turn) => void, onEnd: () => void): Promise<Session> {
  const { ConversationAgent, BrowserAudioInterface, InteractionType } = await import('@sarvam/voice-agents-sdk/browser')
  const agent = new ConversationAgent({
    apiKey: '',
    baseUrl: '/api/voice/',
    config: {
      org_id: 'koodu',
      workspace_id: 'koodu',
      app_id: 'koodu',
      user_identifier: call.call_id,
      user_identifier_type: 'custom',
      interaction_type: InteractionType.CALL,
      input_sample_rate: 16000,
      output_sample_rate: 16000,
      initial_language_name: call.language_name as never,
      initial_bot_message: call.first_message,
      agent_variables: {
        call_kind: call.kind,
        elder_name: call.elder_name,
        news: [call.news, call.starter].filter(Boolean).join(' '),
        line_consent_no: call.lines.consent_no,
        line_ask_message: call.lines.ask_message,
        line_ask_call: call.lines.ask_call,
        line_ask_time: call.lines.ask_time,
        line_bye: call.lines.bye,
      },
    },
    audioInterface: new BrowserAudioInterface(16000),
    transcriptCallback: async (said) => onTurn({ role: said.role === 'user' ? 'user' : 'bot', text: said.content }),
    endCallback: async () => onEnd(),
  })
  try {
    await agent.start()
    if (!(await agent.waitForConnect(10))) throw new Error('no connection')
  } catch (error) {
    await agent.stop().catch(() => {})
    throw error
  }
  return agent
}
