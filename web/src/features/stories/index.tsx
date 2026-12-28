/** /close: who is close to you, which decides who a private recording is offered to first. */
import { useNavigate } from 'react-router-dom'
import type { RouteDef } from '../../features'
import { Hd } from '../../ui/screen'
import { Circles } from './Circles'

function Close() {
  const navigate = useNavigate()
  return (
    <>
      <Hd title="" back="/settings" />
      <Circles onMoved={() => {}} onClose={() => navigate('/settings')} />
    </>
  )
}

export const routes: RouteDef[] = [{ path: '/close', Component: Close }]
