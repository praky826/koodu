/** The browser's side of push: the permission question and this device's subscription. */
import { api } from '../../api'

export const supported = () =>
  'Notification' in window && 'PushManager' in window && 'serviceWorker' in navigator

/** Safari on an iPhone or iPad has no push until the app is on the Home Screen. */
export const needsHomeScreen = () =>
  !supported() &&
  (/iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)) &&
  !matchMedia('(display-mode: standalone)').matches

const bytes = (base64url: string) =>
  Uint8Array.from(atob(base64url.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))

const current = async () => (await navigator.serviceWorker.ready).pushManager.getSubscription()

/** Tell the server where this browser is. Needs permission already given. */
export async function subscribe() {
  const { key } = await api<{ key: string }>('GET', '/push/key')
  const manager = (await navigator.serviceWorker.ready).pushManager
  const subscription =
    (await manager.getSubscription()) ??
    (await manager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(key) }))
  await api('POST', '/push/subscription', subscription.toJSON())
}

/** Signed out: this browser must stop getting the last person's notifications. */
export async function forget() {
  if (supported()) await (await current())?.unsubscribe()
}
