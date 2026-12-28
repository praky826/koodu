/** The few server shapes that several screens read. */
export type Elder = { name: string; lang: string; photo?: string; status: 'none' | 'asking' | 'on' | 'off'; hour: number }
export const elderTime = (t: (key: string) => string, hour: number) =>
  t(hour === 10 ? 'ui.ajji.ten_am' : hour === 18 ? 'ui.ajji.six_pm' : 'ui.ajji.seven_pm')

export type VoiceList = {
  received: { id: string; from: { id: string; name: string }; title: string; len: number; is_new: boolean; at: string }[]
}
