/** Over every screen: the permission question, and the screen a tapped notification asks for. */
import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useMe } from '../../auth'
import { on } from '../../bus'
import { Ask } from './Ask'
import { subscribe, supported } from './push'

/** The demo's lock screen, and anything else that asks for the camera. */
function useCamera() {
  const navigate = useNavigate()
  useEffect(() => on('open_camera', ({ group_id }) => navigate(`/moments/new${group_id ? `?g=${group_id}` : ''}`)), [navigate])
}

export function Overlay() {
  const me = useMe()
  const navigate = useNavigate()
  useCamera()

  useEffect(() => {
    if (supported() && Notification.permission === 'granted') void subscribe().catch(() => {})
  }, [me.id])

  useEffect(() => {
    if (!('serviceWorker' in navigator)) return
    const open = (event: MessageEvent) => {
      if (event.data?.type === 'koodu_open') navigate(event.data.url)
    }
    navigator.serviceWorker.addEventListener('message', open)
    navigator.serviceWorker.startMessages()
    return () => navigator.serviceWorker.removeEventListener('message', open)
  }, [navigate])

  return <Ask />
}
