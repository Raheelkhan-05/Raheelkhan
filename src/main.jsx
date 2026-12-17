import { StrictMode, Suspense, lazy } from 'react'
import { createRoot } from 'react-dom/client'
import SecretDoor from './site/SecretDoor.jsx'
import ErrorBoundary from './ErrorBoundary.jsx'

// Public site and admin area are separate chunks with their own stylesheets,
// so visitors never download admin code and admin styles never leak into the site.
// After a new deploy, an open or cached page can ask for a file that no longer exists. Reload once
// to pick up the new version instead of showing a blank screen.
const RELOAD_FLAG = 'chunk-reload'
const lazyRetry = (load) => lazy(() => load().then(
  (m) => { sessionStorage.removeItem(RELOAD_FLAG); return m },
  (err) => {
    if (sessionStorage.getItem(RELOAD_FLAG)) throw err
    sessionStorage.setItem(RELOAD_FLAG, '1')
    window.location.reload()
    return new Promise(() => {})
  },
))
window.addEventListener('vite:preloadError', (e) => {
  e.preventDefault()
  if (!sessionStorage.getItem(RELOAD_FLAG)) { sessionStorage.setItem(RELOAD_FLAG, '1'); window.location.reload() }
})
const isAdmin = /^\/admin(\/|$)/.test(window.location.pathname)
// Declared separately (not as one ternary) so the bundler attaches the right
// stylesheet to each chunk.
const Admin = lazyRetry(() => import('./admin/Admin.jsx'))
const Site = lazyRetry(() => import('./site/Site.jsx'))
const Study = lazyRetry(() => import('./study/Study.jsx'))
const isStudy = /^\/study(\/|$)/.test(window.location.pathname)
const Shared = lazyRetry(() => import('./study/Shared.jsx'))
const isShared = /^\/shared(\/|$)/.test(window.location.pathname)
const App = isShared ? Shared : isStudy ? Study : isAdmin ? Admin : Site

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ErrorBoundary>
      <Suspense fallback={<p style={{ padding: 24, font: '15px system-ui, sans-serif', color: '#667' }}>Loading…</p>}>
        <App />
        {!isShared && !isStudy && !isAdmin && <SecretDoor />}
      </Suspense>
    </ErrorBoundary>
  </StrictMode>,
)
