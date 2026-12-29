/** What someone in a family courtyard is to you. The same names as `KIN` in koodu/people.py. */
import { getLang } from '../../i18n'

/** Generations above you, then yours, then below. */
export const ROWS: { gen: number; kins: string[] }[] = [
  { gen: 2, kins: ['grandmother', 'grandfather'] },
  { gen: 1, kins: ['mother', 'father', 'mother_in_law', 'father_in_law', 'aunt', 'uncle'] },
  { gen: 0, kins: ['elder_sister', 'elder_brother', 'younger_sister', 'younger_brother', 'wife', 'husband', 'sister_in_law', 'brother_in_law', 'cousin'] },
  { gen: -1, kins: ['daughter', 'son', 'daughter_in_law', 'son_in_law', 'niece', 'nephew'] },
  { gen: -2, kins: ['granddaughter', 'grandson'] },
]
/** Finer words that some languages have for one of these: दादी and नानी, சித்தி and பெரியம்மா. */
const FINER: Record<string, string[]> = {
  grandmother: ['fathers_mother', 'mothers_mother'],
  grandfather: ['fathers_father', 'mothers_father'],
  aunt: ['fathers_sister', 'mothers_sister', 'mothers_elder_sister', 'mothers_younger_sister', 'fathers_elder_brothers_wife', 'fathers_younger_brothers_wife', 'mothers_brothers_wife'],
  uncle: ['fathers_elder_brother', 'fathers_younger_brother', 'mothers_brother', 'fathers_sisters_husband', 'mothers_sisters_husband'],
  sister_in_law: ['elder_brothers_wife', 'husbands_sister', 'wifes_sister'],
  brother_in_law: ['sisters_husband', 'husbands_brother', 'wifes_brother'],
  niece: ['brothers_daughter', 'sisters_daughter'],
  nephew: ['brothers_son', 'sisters_son'],
  granddaughter: ['sons_daughter', 'daughters_daughter'],
  grandson: ['sons_son', 'daughters_son'],
}
/** The relations to offer in this language: the finer ones where it has its own word for them,
 *  else the general one. `now` is always among them. */
export function choices(kins: string[], name: (kin: string) => string, now = ''): string[] {
  return kins.flatMap((kin) => {
    const finer = (FINER[kin] ?? []).filter((one) => name(one) !== name(kin))
    return finer.length ? [...(now === kin ? [kin] : []), ...finer] : [kin]
  })
}
export const general = (kin?: string | null) => Object.keys(FINER).find((one) => FINER[one].includes(kin ?? '')) ?? kin ?? ''

/** Anything else, which your own word names. */
export const OTHER = 'relative'
const ORDER = ROWS.flatMap((row) => row.kins)
export const byKin = (a?: string | null, b?: string | null) => ORDER.indexOf(general(a)) - ORDER.indexOf(general(b))

type Words = Record<string, string[]>
/** Words families use, offered and never filled in: every home has its own. */
const LATIN: Record<string, Words> = {
  ta: { grandmother: ['Paati', 'Ammamma'], grandfather: ['Thatha'], mother: ['Amma'], father: ['Appa'], aunt: ['Athai', 'Chithi', 'Periyamma', 'Mami'], uncle: ['Mama', 'Chithappa', 'Periyappa'], elder_sister: ['Akka'], elder_brother: ['Anna'] },
  hi: { grandmother: ['Dadi', 'Nani'], grandfather: ['Dada', 'Nana'], mother: ['Maa', 'Mummy'], father: ['Papa'], aunt: ['Bua', 'Mausi', 'Chachi', 'Mami'], uncle: ['Chacha', 'Mama', 'Tauji'], elder_sister: ['Didi'], elder_brother: ['Bhaiya'] },
  te: { grandmother: ['Ammamma', 'Nanamma'], grandfather: ['Thatha'], mother: ['Amma'], father: ['Nanna'], aunt: ['Atta', 'Pinni', 'Peddamma'], uncle: ['Mavayya', 'Babai', 'Peddananna'], elder_sister: ['Akka'], elder_brother: ['Anna'] },
  kn: { grandmother: ['Ajji'], grandfather: ['Ajja', 'Thatha'], mother: ['Amma'], father: ['Appa'], aunt: ['Atte', 'Chikkamma', 'Doddamma'], uncle: ['Mava', 'Chikkappa', 'Doddappa'], elder_sister: ['Akka'], elder_brother: ['Anna'] },
  ml: { grandmother: ['Ammamma', 'Achamma'], grandfather: ['Muthachan', 'Appooppan'], mother: ['Amma'], father: ['Achan'], aunt: ['Ammayi', 'Cheriyamma'], uncle: ['Ammavan', 'Cheriyachan'], elder_sister: ['Chechi'], elder_brother: ['Chettan'] },
  bn: { grandmother: ['Thakuma', 'Dida'], grandfather: ['Thakurda', 'Dadu'], mother: ['Maa'], father: ['Baba'], aunt: ['Pishi', 'Mashi', 'Kakima'], uncle: ['Kaku', 'Mama', 'Jethu'], elder_sister: ['Didi'], elder_brother: ['Dada'] },
  mr: { grandmother: ['Aaji'], grandfather: ['Aajoba'], mother: ['Aai'], father: ['Baba'], aunt: ['Aatya', 'Mavshi', 'Kaku'], uncle: ['Kaka', 'Mama'], elder_sister: ['Tai'], elder_brother: ['Dada'] },
  gu: { grandmother: ['Ba', 'Dadi', 'Nani'], grandfather: ['Dada', 'Nana'], mother: ['Mummy'], father: ['Pappa'], aunt: ['Foi', 'Masi', 'Kaki'], uncle: ['Kaka', 'Mama'], elder_sister: ['Ben'], elder_brother: ['Bhai'] },
  pa: { grandmother: ['Dadi', 'Nani'], grandfather: ['Dada', 'Nana'], mother: ['Mummy'], father: ['Papa'], aunt: ['Bhua', 'Massi', 'Chachi'], uncle: ['Chacha', 'Mama', 'Taya'], elder_sister: ['Didi'], elder_brother: ['Veerji'] },
}
const ELDER = [...ROWS[0].kins, ...ROWS[1].kins, 'elder_sister', 'elder_brother']
/** Elders are called by a family word. In an Indian language that is the relation itself; on an
 *  English screen, words of the language this person speaks, in Latin letters. */
export function wordsFor(kin: string, name: (kin: string) => string, speaks: string): string[] {
  const one = general(kin)
  if (!ELDER.includes(one) || one.endsWith('_in_law')) return []
  if (getLang() !== 'en') {
    // "My father's mother" is who she is; பாட்டி is what she is called.
    const described = one.startsWith('grand') && /[^,] /.test(name(kin))
    return name(described ? one : kin).replace(/ \(.*\)/, '').split(', ')
  }
  // Someone who speaks English here still has a Paati or a Nani.
  return LATIN[speaks]?.[one] ?? [...new Set([...(LATIN.ta[one] ?? []), ...(LATIN.hi[one] ?? [])])]
}
