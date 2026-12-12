import { useCallback, useContext, useEffect, useRef, useState } from 'react'
import { Award, Briefcase, ExternalLink, FileText, FolderKanban, KeyRound, LogOut, User, Wrench } from 'lucide-react'
import { isConfigured, supabase } from '../lib/supabase.js'
import Account from './Account.jsx'
import FilesManager from './FilesManager.jsx'
import ListEditor from './ListEditor.jsx'
import Login from './Login.jsx'
import ProfileEditor from './ProfileEditor.jsx'
import { Spinner, UIProvider } from './ui.jsx'
import { GuardContext, useUI } from './ui-context.js'
import {
  achievementBlank, achievementFields, experienceBlank, experienceFields,
  projectBlank, projectFields, skillBlank, skillFields,
} from './schemas.js'
import './admin.css'

const LISTS = {
  experience: {
    table: 'pf_experience', title: 'Experience', noun: 'entry',
    intro: 'Jobs, internships and education, in the order they appear on the site.',
    fields: experienceFields, blank: experienceBlank,
    getTitle: (i) => i.organization,
    getSubtitle: (i) => [i.title, [i.start_label, i.end_label].filter(Boolean).join(' – ')].filter(Boolean).join(' · '),
  },
  projects: {
    table: 'pf_projects', title: 'Projects', noun: 'project',
    intro: 'Work and personal projects.',
    fields: projectFields, blank: projectBlank, imageKey: 'image_path',
    getTitle: (i) => i.name,
    getSubtitle: (i) => [i.category, i.status].filter(Boolean).join(' · ') || 'No category',
  },
  skills: {
    table: 'pf_skill_groups', title: 'Skills', noun: 'skill group',
    intro: 'Groups of skills, shown as plain lists.',
    fields: skillFields, blank: skillBlank,
    getTitle: (i) => i.title,
    getSubtitle: (i) => `${i.items.length} skill${i.items.length === 1 ? '' : 's'}`,
  },
  achievements: {
    table: 'pf_achievements', title: 'Achievements', noun: 'achievement',
    intro: 'Awards, certifications and badges.',
    fields: achievementFields, blank: achievementBlank, needsDocs: true,
    getTitle: (i) => i.title,
    getSubtitle: (i) => [i.issuer, i.date_label].filter(Boolean).join(' · ') || 'No details',
  },
}

const NAV = [
  { id: 'profile', label: 'Profile', icon: User },
  { id: 'experience', label: 'Experience', icon: Briefcase },
  { id: 'projects', label: 'Projects', icon: FolderKanban },
  { id: 'skills', label: 'Skills', icon: Wrench },
  { id: 'achievements', label: 'Achievements', icon: Award },
  { id: 'files', label: 'Files', icon: FileText },
  { id: 'account', label: 'Account', icon: KeyRound },
]

const sectionFromHash = () => {
  const id = window.location.hash.replace(/^#\/?/, '')
  return NAV.some((n) => n.id === id) ? id : 'profile'
}

function Shell({ session }) {
  const { confirm } = useUI()
  const guardRef = useContext(GuardContext)
  const [section, setSection] = useState(sectionFromHash)

  useEffect(() => {
    const onHash = () => setSection(sectionFromHash())
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  const go = useCallback(
    async (id) => {
      if (id === section) return
      if (guardRef.current) {
        const ok = await confirm({
          title: 'Leave without saving?',
          body: 'You have unsaved changes on this page.',
          confirmLabel: 'Discard changes',
          danger: true,
        })
        if (!ok) return
        guardRef.current = false
      }
      window.location.hash = `/${id}`
    },
    [section, guardRef, confirm],
  )

  const signOut = async () => {
    if (guardRef.current) {
      const ok = await confirm({ title: 'Sign out without saving?', confirmLabel: 'Sign out', danger: true })
      if (!ok) return
      guardRef.current = false
    }
    await supabase.auth.signOut()
  }

  let content
  if (section === 'profile') content = <ProfileEditor />
  else if (section === 'files') content = <FilesManager />
  else if (section === 'account') content = <Account email={session.user.email} />
  else content = <ListEditor key={section} {...LISTS[section]} />

  return (
    <div className="shell">
      <header className="topbar">
        <strong className="brand">Portfolio admin</strong>
        <div className="row">
          <a className="btn small" href="/study">Study notes</a>
          <a className="btn small" href="/" target="_blank" rel="noopener noreferrer">
            View site <ExternalLink size={14} />
          </a>
          <button type="button" className="btn small" onClick={signOut}>
            <LogOut size={14} /> Sign out
          </button>
        </div>
      </header>
      <div className="body">
        <nav className="sidenav" aria-label="Admin sections">
          {NAV.map((item) => {
            const Icon = item.icon
            return (
              <button
                key={item.id}
                type="button"
                className={section === item.id ? 'on' : ''}
                aria-current={section === item.id ? 'page' : undefined}
                onClick={() => go(item.id)}
              >
                <Icon size={17} /> <span>{item.label}</span>
              </button>
            )
          })}
        </nav>
        <main className="content">{content}</main>
      </div>
    </div>
  )
}

function Gate({ View = Shell }) {
  const [session, setSession] = useState(undefined) // undefined = still checking
  const [check, setCheck] = useState(null) // { uid, ok }

  useEffect(() => {
    let alive = true
    supabase.auth.getSession().then(({ data }) => alive && setSession(data.session))
    const { data } = supabase.auth.onAuthStateChange((_event, s) => setSession(s))
    return () => {
      alive = false
      data.subscription.unsubscribe()
    }
  }, [])

  const uid = session?.user?.id
  useEffect(() => {
    if (!uid) return undefined
    let alive = true
    supabase.rpc('pf_is_admin').then(({ data, error }) => alive && setCheck({ uid, ok: !error && data === true }))
    return () => {
      alive = false
    }
  }, [uid])

  useEffect(() => {
    document.title = 'Admin'
    const meta = document.createElement('meta')
    meta.name = 'robots'
    meta.content = 'noindex,nofollow'
    document.head.appendChild(meta)
    return () => meta.remove()
  }, [])

  if (session === undefined) return <Spinner />
  if (!session) return <Login />
  if (check?.uid !== uid) return <Spinner label="Checking access" />
  if (!check.ok) {
    return (
      <main className="login">
        <div className="panel">
          <h1>No access</h1>
          <p className="lead">
            <strong>{session.user.email}</strong> is signed in but isn’t set up as the admin. Run <code>supabase/schema.sql</code> after
            creating this user, then sign in again.
          </p>
          <button className="btn primary block" onClick={() => supabase.auth.signOut()}>Sign out</button>
        </div>
      </main>
    )
  }
  return <View session={session} />
}

export default function Admin({ View }) {
  const guard = useRef(false)
  if (!isConfigured) {
    return (
      <main className="login">
        <div className="panel">
          <h1>Not connected</h1>
          <p className="lead">
            Set <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code> in your <code>.env</code> file, then restart.
          </p>
        </div>
      </main>
    )
  }
  return (
    <GuardContext.Provider value={guard}>
      <UIProvider>
        <Gate View={View} />
      </UIProvider>
    </GuardContext.Provider>
  )
}
