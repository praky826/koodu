/** Home before there is any courtyard: the yard, a seed in its pot, and one thing to do. */
import { useT } from '../i18n'
import { Button } from '../ui'
import { PlantStage } from '../ui/plant/stage'
import { useYardTime } from '../ui/Yard'
import { Pictured } from './Pictured'

export function FirstHome({ name, onCreate, onJoin }: { name: string; onCreate: () => void; onJoin: () => void }) {
  const t = useT()
  const mood = useYardTime()
  return (
    <Pictured sheet={false} lap={20} least={170} most={(page) => page * 0.6}
      // Only a picture: no plant grows here yet.
      picture={(height) => <div aria-hidden="true" inert><PlantStage plant={{ species: 'tulsi', day: 1 }} mood={mood} height={`${height}px`} floor={0.76} clear={0.2} yard /></div>}>
      <h1>{name ? t('courtyard.hello', { name }) : t('courtyard.hello_plain')}</h1>
      <p style={{ marginTop: 6 }}>{t('courtyard.empty')}</p>
      <div className="st" style={{ marginTop: 20 }}>
        <Button data-testid="home.create" onClick={onCreate}>{t('courtyard.create')}</Button>
        <Button variant="ghost" data-testid="home.join" onClick={onJoin}>{t('courtyard.join')}</Button>
      </div>
    </Pictured>
  )
}
