import { useEffect, useState } from 'react'
import { Menu, Moon, Sun, X } from 'lucide-react'
import { isConfigured } from '../lib/config.js'
import { usePortfolio } from '../lib/usePortfolio.js'
import { About, Achievements, Contact, Experience, Hero, Highlights, Projects, ResumeButton, Skills } from './sections.jsx'
import './site.css'

function useTheme() {
  const [theme, setTheme] = useState(() => document.documentElement.getAttribute('data-theme') || 'light')
  const toggle = () => {
    const next = theme === 'dark' ? 'light' : 'dark'
    document.documentElement.setAttribute('data-theme', next)
    try {
      localStorage.setItem('theme', next)
    } catch {
      /* ignore */
    }
    setTheme(next)
  }
  return [theme, toggle]
}

function useActiveSection(ids) {
  const [active, setActive] = useState('')
  const key = ids.join('|')
  useEffect(() => {
    const els = key.split('|').map((id) => document.getElementById(id)).filter(Boolean)
    if (!els.length || !('IntersectionObserver' in window)) return undefined
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => e.isIntersecting && setActive(e.target.id))
      },
      { rootMargin: '-40% 0px -55% 0px' },
    )
    els.forEach((el) => io.observe(el))
    return () => io.disconnect()
  }, [key])
  return active
}

function useReveal(ready) {
  useEffect(() => {
    if (!ready || !('IntersectionObserver' in window)) return undefined
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined
    const root = document.documentElement
    root.classList.add('rv')
    const io = new IntersectionObserver(
      (entries) =>
        entries.forEach((e) => {
          if (e.isIntersecting) {
            e.target.classList.add('in')
            io.unobserve(e.target)
          }
        }),
      { rootMargin: '0px 0px -8% 0px', threshold: 0.05 },
    )
    document.querySelectorAll('[data-reveal]').forEach((el) => io.observe(el))
    return () => {
      io.disconnect()
      root.classList.remove('rv')
    }
  }, [ready])
}

function Header({ profile, resume, links }) {
  const [theme, toggleTheme] = useTheme()
  const [open, setOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const active = useActiveSection(links.map((l) => l.id))

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  useEffect(() => {
    if (!open) return undefined
    const onKey = (e) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  return (
    <div className={`site-header ${scrolled ? 'scrolled' : ''}`}>
      <div className="wrap">
        <a className="wordmark" href="#top">
          {profile.full_name}
        </a>
        <nav className="nav" aria-label="Primary">
          <div className="nav-links">
            {links.map((l) => (
              <a key={l.id} href={`#${l.id}`} aria-current={active === l.id ? 'true' : undefined}>
                {l.label}
              </a>
            ))}
          </div>
          <div className="nav-tools">
            <ResumeButton resume={resume} className="btn small outline">
              Resume
            </ResumeButton>
            <button
              type="button"
              className="icon-btn"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            >
              {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
            </button>
            <button
              type="button"
              className="icon-btn menu-btn"
              onClick={() => setOpen(!open)}
              aria-expanded={open}
              aria-controls="mobile-panel"
              aria-label={open ? 'Close menu' : 'Open menu'}
            >
              {open ? <X size={18} /> : <Menu size={18} />}
            </button>
          </div>
        </nav>
      </div>
      {open && (
        <div className="mobile-panel" id="mobile-panel" onClick={() => setOpen(false)}>
          {links.map((l) => (
            <a key={l.id} href={`#${l.id}`}>
              {l.label}
            </a>
          ))}
          {resume && (
            <div style={{ paddingTop: 16 }}>
              <ResumeButton resume={resume} className="btn" />
            </div>
          )}
        </div>
      )}
    </div>
  )
}

function Notice({ title, children }) {
  return (
    <div className="state" role="status">
      <h1>{title}</h1>
      {children}
    </div>
  )
}

export default function Site() {
  const { data, loading, error } = usePortfolio()
  useReveal(Boolean(data))

  useEffect(() => {
    const p = data?.profile
    if (!p) return
    if (p.seo_title) document.title = p.seo_title
    if (p.seo_description) {
      document.querySelector('meta[name="description"]')?.setAttribute('content', p.seo_description)
    }
  }, [data])

  if (!isConfigured) {
    return (
      <Notice title="Almost there">
        <p>
          The site isn't connected to Supabase yet. Copy <code>.env.example</code> to <code>.env</code>, fill in{' '}
          <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code>, then restart the dev server.
        </p>
      </Notice>
    )
  }
  if (!data) {
    if (loading) {
      return (
        <div className="state" aria-busy="true" aria-label="Loading">
          <div className="skeleton" style={{ width: 120 }} />
          <div className="skeleton" style={{ width: 320, height: 40 }} />
          <div className="skeleton" style={{ width: 260 }} />
        </div>
      )
    }
    return (
      <Notice title="Couldn't load the site">
        <p>{error}</p>
        <p>
          <a href="/">Try again</a>
        </p>
      </Notice>
    )
  }

  const { profile, experience, projects, skill_groups: skills, achievements, resume } = data
  const links = [
    (profile.about_body || profile.focus_areas?.length) && { id: 'about', label: 'About' },
    experience.length > 0 && { id: 'experience', label: 'Experience' },
    projects.length > 0 && { id: 'projects', label: 'Projects' },
    skills.length > 0 && { id: 'skills', label: 'Skills' },
    achievements.length > 0 && { id: 'achievements', label: 'Achievements' },
    { id: 'contact', label: 'Contact' },
  ].filter(Boolean)

  return (
    <>
      <a className="skip" href="#main">
        Skip to content
      </a>
      <Header profile={profile} resume={resume} links={links} />
      <main id="main">
        <Hero profile={profile} resume={resume} />
        <Highlights items={profile.highlights} />
        <About profile={profile} />
        <Experience items={experience} />
        <Projects items={projects} />
        <Skills groups={skills} />
        <Achievements items={achievements} />
        <Contact profile={profile} resume={resume} />
      </main>
      <footer className="site-footer">
        <div className="wrap">
          <span>
            © {new Date().getFullYear()} {profile.full_name}
          </span>
          <a href="#top">Back to top</a>
        </div>
      </footer>
    </>
  )
}
