/** The old address of the camera. Taking a photo is now /moments/new; what was asked for is kept. */
import { Navigate, useLocation, useSearchParams } from 'react-router-dom'

export function Camera() {
  const { state } = useLocation()
  const [query] = useSearchParams()
  const group = query.get('g') ?? query.get('group')
  return <Navigate to={group ? `/moments/new?g=${encodeURIComponent(group)}` : '/moments/new'} state={state} replace />
}
