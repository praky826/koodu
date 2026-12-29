/** /help: what each place is for, in a sentence or two, and the small tips again. */
import { useT } from '../../i18n'
import { Button, toast } from '../../ui'
import { Aloud } from '../../ui/Aloud'
import { I } from '../../ui/icons'
import { Hd, Scr } from '../../ui/screen'
import { resetTips } from '../../ui/Tip'
import { useYardTime, YardBand } from '../../ui/Yard'
import { usePlants } from '../plant/store'

const PARTS = [['courtyard', I.pot], ['quest', I.leaf], ['moment', I.cam], ['memory', I.book], ['wrap', I.gift], ['talk', I.chat], ['privacy', I.shield]] as const

export function Help() {
  const t = useT()
  const plants = usePlants()
  const mood = useYardTime()
  const again = () => {
    resetTips()
    localStorage.removeItem('koodu_tour_seen')
    toast(t('you.tips_back'))
  }
  return (
    <>
      <Hd title={t('you.help')} back="/profile" />
      <Scr pad="8px 20px 130px">
        {/* First what the app is for. */}
        <section className="cd help-first">
          <YardBand plant={plants?.[0] ?? { species: 'tulsi', day: 24 }} height={170} tall={150} mood={mood} />
          <div>
            <h2>{t('core.desk_title')}</h2>
            <p className="read">{t('core.desk_text')}</p>
            <Aloud text={`${t('core.desk_title')} ${t('core.desk_text')}`} />
          </div>
        </section>
        <div className="reading">
          {PARTS.map(([key, Icon]) => (
            <section key={key} className="cd">
              <div className="rw"><span className="tl"><Icon /></span><h2 className="g">{t(`you.${key}`)}</h2></div>
              <p className="read">{t(`you.${key}_text`)}</p>
              <Aloud text={`${t(`you.${key}`)}. ${t(`you.${key}_text`)}`} />
            </section>
          ))}
        </div>
        <Button variant="ghost" style={{ marginTop: 24 }} data-testid="you.tips" onClick={again}>{t('you.tips')}</Button>
      </Scr>
    </>
  )
}
