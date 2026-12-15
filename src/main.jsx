import { StrictMode, Suspense, lazy } from 'react'
import { createRoot } from 'react-dom/client'
import SecretDoor from './site/SecretDoor.jsx'

// Public site and admin area are separate chunks with their own stylesheets,
// so visitors never download admin code and admin styles never leak into the site.
const isAdmin = /^\/admin(\/|$)/.test(window.location.pathname)
// Declared separately (not as one ternary) so the bundler attaches the right
// stylesheet to each chunk.
const Admin = lazy(() => import('./admin/Admin.jsx'))
const Site = lazy(() => import('./site/Site.jsx'))
const Study = lazy(() => import('./study/Study.jsx'))
const isStudy = /^\/study(\/|$)/.test(window.location.pathname)
const Shared = lazy(() => import('./study/Shared.jsx'))
const isShared = /^\/shared(\/|$)/.test(window.location.pathname)
const App = isShared ? Shared : isStudy ? Study : isAdmin ? Admin : Site

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <Suspense fallback={null}>
      <App />
      {!isShared && !isStudy && !isAdmin && <SecretDoor />}
    </Suspense>
  </StrictMode>,
)
