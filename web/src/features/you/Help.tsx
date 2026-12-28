/** /help: what each place is for, in a sentence or two, and the small tips again. */
import { useT } from '../../i18n'
import { Button, toast } from '../../ui'
import { I } from '../../ui/icons'
import { Hd, Scr } from '../../ui/screen'
import { resetTips } from '../../ui/Tip'

const PARTS = [['courtyard', I.pot], ['quest', I.leaf], ['moment', I.cam], ['snap', I.pic], ['memory', I.book], ['wrap', I.gift], ['talk', I.chat], ['privacy', I.shield]] as const

export function Help() {
  const t = useT()
  const again = () => {
    resetTips()
    localStorage.removeItem('koodu_tour_seen')
    toast(t('you.tips_back'))
  }
  return (
    <>
      <Hd title={t('you.help')} back="/profile" />
      <Scr pad="6px 20px 130px">
        <div className="st">
          {PARTS.map(([key, Icon]) => (
            <div key={key} className="cd rw" style={{ alignItems: 'flex-start' }}>
              <span className="tl"><Icon /></span>
              <div className="g"><h3>{t(`you.${key}`)}</h3><p style={{ marginTop: 3 }}>{t(`you.${key}_text`)}</p></div>
            </div>
          ))}
        </div>
        <Button variant="ghost" style={{ marginTop: 18 }} data-testid="you.tips" onClick={again}>{t('you.tips')}</Button>
      </Scr>
    </>
  )
}
