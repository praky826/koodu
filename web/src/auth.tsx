/** Who is signed in. `const { me } = useAuth()`; `useMe()` inside signed-in screens. */
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { api, onMe, type Me } from './api'
import { setLang } from './i18n'

type State = { me: Me | null; ready: boolean }
const AuthContext = createContext<State>({ me: null, ready: false })

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>({ me: null, ready: false })
  useEffect(() => {
    onMe((me) => {
      setState({ me, ready: true })
      if (me) void setLang(me.lang)
    })
    api('GET', '/me').catch(() => setState({ me: null, ready: true }))
  }, [])
  return <AuthContext value={state}>{children}</AuthContext>
}

export const useAuth = () => useContext(AuthContext)

export function useMe(): Me {
  const { me } = useAuth()
  if (!me) throw new Error('useMe needs a signed-in screen')
  return me
}
