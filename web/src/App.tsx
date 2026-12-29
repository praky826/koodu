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
import { liftSplash } from './splash'
import { clearMarks } from './tulsi'
import { Toasts } from './ui'
import { Dock, docked } from './ui/Dock'
import { AppTime } from './ui/AppTime'
import { PeopleProvider } from './ui/people'
import { useTextSize } from './ui/screen'
import './ui/glow.css'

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

/** The whole window, whatever its size. Pages keep a readable width inside it. */
function Phone({ children, docked = false }: { children: ReactNode; docked?: boolean }) {
  const size = useTextSize()
  return <div className={`ph live ${size === 1 ? '' : size === 2 ? 'big' : 'bigger'} ${docked ? 'docked' : ''}`}>{children}</div>
}

/** Going deeper comes in from the right, going back from the left, a new place just rises. */
const depthOf = (path: string) => (path === '/' || /^\/(moments|memories|profile)$/.test(path) ? 0 : path.split('/').length)
function useWay(path: string) {
  const last = useRef({ path, way: 'side' })
  if (last.current.path !== path) {
    const step = depthOf(path) - depthOf(last.current.path)
    last.current = { path, way: step > 0 ? 'in' : step < 0 ? 'out' : 'side' }
  }
  return last.current.way
}

export function App() {
  useT() // redraw everything when the language changes
  const { me, ready } = useAuth()
  const { pathname } = useLocation()
  useGate()
  const way = useWay(pathname)
  useEffect(() => {
    if (ready && !me) clearMarks()
  }, [me, ready])
  useEffect(() => {
    if (ready) liftSplash()
  }, [ready])
  if (!ready) return null

  if (!me) {
    const invited = matchPath('/join/:token', pathname)
    const open = featureRoutes.find(
      (r) => (r.public || ALWAYS_OPEN.includes(r.path)) && matchPath(r.path, pathname),
    )
    return (
      <Phone>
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
      <PeopleProvider>
      <Phone docked={docked(pathname)}>
        <AppTime />
        <main key={pathname} className="ui new" data-way={way}>
          <Routes>
            {routes.map(({ path, Component }) => (
              <Route key={path} path={path} element={<Component />} />
            ))}
            <Route path="*" element={<Home />} />
          </Routes>
        </main>
        {docked(pathname) && <Dock />}
        <Slot name="overlay" />
        <Toasts />
      </Phone>
      </PeopleProvider>
    </LiveProvider>
  )
}
