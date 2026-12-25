/**
 * The shell. Routes from features replace the foundation's on the same path.
 * Signed out: everything shows the sign-in screen, except /language, /privacy and
 * routes marked public.
 */
import { useEffect } from 'react'
import { matchPath, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from './auth'
import { featureRoutes, hasRoute, Slot } from './features'
import { chosenLang, useT } from './i18n'
import { LiveProvider } from './live'
import { Group } from './screens/Group'
import { Home } from './screens/Home'
import { Join } from './screens/Join'
import { Settings } from './screens/Settings'
import { StoriesSoon } from './screens/Stories'
import { Welcome } from './screens/Welcome'
import { Toasts } from './ui'

const NEXT = 'koodu_next'
const ALWAYS_OPEN = ['/language', '/privacy']

const core = [
  { path: '/', Component: Home },
  { path: '/g/:id', Component: Group },
  { path: '/join/:token', Component: Join },
  { path: '/settings', Component: Settings },
  { path: '/stories', Component: StoriesSoon },
]
const routes = [...core.filter((r) => !hasRoute(r.path)), ...featureRoutes]

/** Sends a newcomer to language, then setup, and brings them back afterwards. */
function useGate() {
  const { me, ready } = useAuth()
  const { pathname, search } = useLocation()
  const navigate = useNavigate()
  useEffect(() => {
    if (!ready) return
    const here = pathname + search
    const goFirst = (path: string) => {
      if (here !== '/' && !sessionStorage.getItem(NEXT)) sessionStorage.setItem(NEXT, here)
      navigate(path, { replace: true })
    }
    if (ALWAYS_OPEN.includes(pathname)) return
    if (!chosenLang() && hasRoute('/language')) return goFirst('/language')
    if (me && !me.setup_done && hasRoute('/setup')) {
      if (pathname !== '/setup') goFirst('/setup')
      return
    }
    const next = sessionStorage.getItem(NEXT)
    if (next && pathname === '/') {
      sessionStorage.removeItem(NEXT)
      navigate(next, { replace: true })
    }
  }, [me, ready, pathname, search, navigate])
}

export function App() {
  useT() // redraw everything when the language changes
  const { me, ready } = useAuth()
  const { pathname } = useLocation()
  useGate()
  if (!ready) return null

  if (!me) {
    const open = featureRoutes.find(
      (r) => (r.public || ALWAYS_OPEN.includes(r.path)) && matchPath(r.path, pathname),
    )
    return (
      <main>
        {open ? <open.Component /> : <Welcome />}
        <Slot name="welcome" />
        <Toasts />
      </main>
    )
  }
  return (
    <LiveProvider key={me.id}>
      <main>
        <Routes>
          {routes.map(({ path, Component }) => (
            <Route key={path} path={path} element={<Component />} />
          ))}
          <Route path="*" element={<Home />} />
        </Routes>
      </main>
      <Slot name="overlay" />
      <Toasts />
    </LiveProvider>
  )
}
