/**
 * The shell: one `.ph` box holds the whole app. Routes from features replace the
 * foundation's on the same path. Signed out: everything shows the sign-in screen, except
 * /join/:token, /language, /privacy and routes marked public.
 */
import { useEffect, useRef, type ReactNode } from 'react'
import { matchPath, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from './auth'
import { featureRoutes, hasRoute, Slot } from './features'
import { chosenLang, useT } from './i18n'
import { LiveProvider } from './live'
import { Group } from './screens/Group'
import { Home } from './screens/Home'
import { Join } from './screens/Join'
import { People } from './screens/People'
import { Settings } from './screens/Settings'
import { StoriesSoon } from './screens/Stories'
import { Welcome, WelcomeSlot } from './screens/Welcome'
import { clearMarks } from './tulsi'
import { Toasts } from './ui'
import { Dock, DOCKED } from './ui/Dock'
import { SignedInBar, StatusBar } from './ui/StatusBar'
import { useBig } from './ui/screen'

const NEXT = 'koodu_next'
const ALWAYS_OPEN = ['/language', '/privacy']

const core = [
  { path: '/', Component: Home },
  { path: '/g/:id', Component: Group },
  { path: '/g/:id/people', Component: People },
  { path: '/join/:token', Component: Join },
  { path: '/settings', Component: Settings },
  { path: '/profile', Component: Settings },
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
      if (here !== '/' && pathname !== '/setup' && !sessionStorage.getItem(NEXT)) sessionStorage.setItem(NEXT, here)
      navigate(path, { replace: true })
    }
    if (ALWAYS_OPEN.includes(pathname)) return
    // An invite shows its plant before anything is asked.
    if (!me && matchPath('/join/:token', pathname)) return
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

/** The frame. Keeps --kx, --ky (screen against 390x844) and the desktop phone's zoom. */
function Phone({ children }: { children: ReactNode }) {
  const big = useBig()
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const ph = ref.current!
    const fit = () => {
      const zoom = innerWidth >= 600 ? Math.min(1, (innerHeight - 60) / 844) : 1
      document.documentElement.style.setProperty('--zoom', String(zoom))
      document.documentElement.style.setProperty('--kx', String(ph.clientWidth / 390))
      document.documentElement.style.setProperty('--ky', String(ph.clientHeight / 844))
    }
    fit()
    const watch = new ResizeObserver(fit)
    watch.observe(ph)
    addEventListener('resize', fit)
    return () => {
      watch.disconnect()
      removeEventListener('resize', fit)
    }
  }, [])
  return (
    <div ref={ref} className={`ph live ${big ? 'big' : ''}`}>
      {children}
    </div>
  )
}

export function App() {
  useT() // redraw everything when the language changes
  const { me, ready } = useAuth()
  const { pathname } = useLocation()
  useGate()
  useEffect(() => {
    if (ready && !me) clearMarks()
  }, [me, ready])
  if (!ready) return null

  if (!me) {
    const invited = matchPath('/join/:token', pathname)
    const open = featureRoutes.find(
      (r) => (r.public || ALWAYS_OPEN.includes(r.path)) && matchPath(r.path, pathname),
    )
    return (
      <Phone>
        <StatusBar />
        <main key={pathname} className="ui new">
          {invited ? (
            <Routes>
              <Route path="/join/:token" element={<Join />} />
            </Routes>
          ) : open ? (
            <>
              <open.Component />
              {/* Language places the welcome slot itself, as Join and Welcome do. */}
              {open.path !== '/language' && <WelcomeSlot />}
            </>
          ) : (
            <Welcome />
          )}
        </main>
        <Toasts />
      </Phone>
    )
  }
  return (
    <LiveProvider key={me.id}>
      <Phone>
        <SignedInBar />
        <main key={pathname} className="ui new">
          <Routes>
            {routes.map(({ path, Component }) => (
              <Route key={path} path={path} element={<Component />} />
            ))}
            <Route path="*" element={<Home />} />
          </Routes>
        </main>
        {DOCKED.includes(pathname) && <Dock />}
        <Slot name="overlay" />
        <Toasts />
      </Phone>
    </LiveProvider>
  )
}
