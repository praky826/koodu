/** Which plant a group has, and what its stages are called: a family a tulsi, friends an apple tree. */
export type Kind = 'tulsi' | 'apple'

export const kindOf = (group: { type: string }): Kind => (group.type === 'friends' ? 'apple' : 'tulsi')

/** A seed and a sprout have the same name for both. As in server/koodu/plant.py. */
export const stageKey = (kind: Kind, stage: number) =>
  kind === 'apple' && stage > 1 ? `core.tree.${stage}` : `core.stage.${stage}`
