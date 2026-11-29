import { StrictMode, Suspense, lazy } from 'react'
import { createRoot } from 'react-dom/client'

// Public site and admin area are separate chunks with their own stylesheets,
// so visitors never download admin code and admin styles never leak into the site.
const isAdmin = /^\/admin(\/|$)/.test(window.location.pathname)
// Declared separately (not as one ternary) so the bundler attaches the right
// stylesheet to each chunk.
const Admin = lazy(() => import('./admin/Admin.jsx'))
const Site = lazy(() => import('./site/Site.jsx'))
const App = isAdmin ? Admin : Site

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <Suspense fallback={null}>
      <App />
    </Suspense>
  </StrictMode>,
)
