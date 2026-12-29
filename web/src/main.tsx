import './theme.css' // tokens first
import './i18n/fonts'
import './styles.css' // before App, so a feature's CSS can override a shared class
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { App } from './App'
import { AuthProvider } from './auth'
import { Desk } from './Desk'
import { startSplash } from './splash'

if ('serviceWorker' in navigator) void navigator.serviceWorker.register('/sw.js').catch(() => {})

startSplash()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Desk>
      <BrowserRouter>
        <AuthProvider>
          <App />
        </AuthProvider>
      </BrowserRouter>
    </Desk>
  </StrictMode>,
)
