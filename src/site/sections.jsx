import { useState } from 'react'
import { ArrowUpRight, Download } from 'lucide-react'
import { publicUrl } from '../lib/media.js'

const paragraphs = (text) =>
  (text || '')
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean)

const resumeHref = (resume) =>
  resume ? publicUrl(resume.file_path, { download: resume.file_name || 'resume.pdf' }) : ''

const safeHref = (url) => (/^(https?:|mailto:|tel:)/i.test(url || '') ? url : '')

export function ResumeButton({ resume, className = 'btn', children = 'Download resume' }) {
  if (!resume) return null
  return (
    <a className={className} href={resumeHref(resume)} download>
      <Download size={16} aria-hidden="true" />
      {children}
    </a>
  )
}

function Section({ id, title, children, className = '' }) {
  return (
    <section id={id} className={`section ${className}`} aria-labelledby={`${id}-title`}>
      <div className="wrap section-grid">
        <h2 className="section-title" id={`${id}-title`} data-reveal>
          {title}
        </h2>
        <div data-reveal>{children}</div>
      </div>
    </section>
  )
}

export function Hero({ profile, resume }) {
  const photo = profile.photo_path ? publicUrl(profile.photo_path) : ''
  const mail = profile.email ? `mailto:${profile.email}` : ''
  return (
    <header className="hero" id="top">
      <div className={`wrap hero-grid ${photo ? 'has-photo' : ''}`}>
        <div>
          {profile.role_title && <p className="eyebrow">{profile.role_title}</p>}
          <h1>{profile.hero_headline || profile.full_name}</h1>
          {profile.hero_intro && <p className="hero-intro">{profile.hero_intro}</p>}
          <div className="hero-actions">
            <ResumeButton resume={resume} />
            {mail && (
              <a className="link-arrow" href={mail}>
                Email me <ArrowUpRight size={16} aria-hidden="true" />
              </a>
            )}
          </div>
        </div>
        {photo && (
          <figure className="photo">
            <div className="photo-frame">
              <img
                src={photo}
                alt={profile.photo_alt || profile.full_name}
                width="800"
                height="1000"
                fetchPriority="high"
                decoding="async"
              />
            </div>
            {(profile.location || (profile.show_availability && profile.availability_text)) && (
              <figcaption>
                {profile.location && <span>{profile.location}</span>}
                {profile.show_availability && profile.availability_text && (
                  <span>
                    <i className="status-dot" aria-hidden="true" />
                    {profile.availability_text}
                  </span>
                )}
              </figcaption>
            )}
          </figure>
        )}
      </div>
    </header>
  )
}

export function Highlights({ items }) {
  if (!items?.length) return null
  return (
    <div className="wrap" data-reveal>
      <dl className="highlights">
        {items.map((h, i) => (
          <div key={i}>
            <dt>{h.value}</dt>
            <dd>{h.label}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

export function About({ profile }) {
  const paras = paragraphs(profile.about_body)
  const focus = profile.focus_areas || []
  if (!paras.length && !focus.length) return null
  return (
    <Section id="about" title="About">
      <div className="prose">
        {paras.map((p, i) => (
          <p key={i}>{p}</p>
        ))}
      </div>
      {focus.length > 0 && (
        <dl className="focus">
          {focus.map((f, i) => (
            <div key={i}>
              <dt>{f.title}</dt>
              <dd>{f.text}</dd>
            </div>
          ))}
        </dl>
      )}
    </Section>
  )
}

function Entry({ item }) {
  const [open, setOpen] = useState(false)
  const LIMIT = 4
  const bullets = item.bullets || []
  const shown = open ? bullets : bullets.slice(0, LIMIT)
  const dates = [item.start_label, item.end_label].filter(Boolean).join(' – ')
  return (
    <article className="entry">
      <p className="entry-dates">{dates}</p>
      <div>
        <h3>{item.organization}</h3>
        <p className="entry-role">
          {item.title}
          {item.location && <span> · {item.location}</span>}
        </p>
        {item.summary && <p className="entry-summary">{item.summary}</p>}
        {shown.length > 0 && (
          <ul className="bullets">
            {shown.map((b, i) => (
              <li key={i}>{b}</li>
            ))}
          </ul>
        )}
        {bullets.length > LIMIT && (
          <button type="button" className="more-btn" aria-expanded={open} onClick={() => setOpen(!open)}>
            {open ? 'Show less' : `Show ${bullets.length - LIMIT} more`}
          </button>
        )}
        {item.tags?.length > 0 && (
          <ul className="meta-list" aria-label="Technologies">
            {item.tags.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        )}
      </div>
    </article>
  )
}

export function Experience({ items }) {
  const work = items.filter((e) => e.kind !== 'education')
  const edu = items.filter((e) => e.kind === 'education')
  if (!items.length) return null
  return (
    <Section id="experience" title="Experience">
      {work.map((e) => (
        <Entry key={e.id} item={e} />
      ))}
      {edu.length > 0 && (
        <>
          <h3 className="subhead">Education</h3>
          {edu.map((e) => (
            <Entry key={e.id} item={e} />
          ))}
        </>
      )}
    </Section>
  )
}

export function Projects({ items }) {
  if (!items.length) return null
  return (
    <Section id="projects" title="Projects">
      {items.map((p) => {
        const image = p.image_path ? publicUrl(p.image_path) : ''
        const github = safeHref(p.github_url)
        const demo = safeHref(p.demo_url)
        return (
          <article key={p.id} className={`project ${image ? 'has-image' : ''}`}>
            <div>
              {(p.category || p.status) && (
                <p className="project-kicker">
                  {p.category && <span>{p.category}</span>}
                  {p.status && <span>{p.status}</span>}
                </p>
              )}
              <h3>{p.name}</h3>
              {p.summary && <p className="entry-summary">{p.summary}</p>}
              {p.highlights?.length > 0 && (
                <ul className="bullets">
                  {p.highlights.map((h, i) => (
                    <li key={i}>{h}</li>
                  ))}
                </ul>
              )}
              {p.stack?.length > 0 && (
                <ul className="meta-list" aria-label="Technologies">
                  {p.stack.map((t) => (
                    <li key={t}>{t}</li>
                  ))}
                </ul>
              )}
              {(github || demo) && (
                <div className="project-links">
                  {demo && (
                    <a className="link-arrow" href={demo} target="_blank" rel="noopener noreferrer">
                      Live demo <ArrowUpRight size={16} aria-hidden="true" />
                    </a>
                  )}
                  {github && (
                    <a className="link-arrow" href={github} target="_blank" rel="noopener noreferrer">
                      Source code <ArrowUpRight size={16} aria-hidden="true" />
                    </a>
                  )}
                </div>
              )}
            </div>
            {image && (
              <figure>
                <div className="photo-frame">
                  <img src={image} alt={`${p.name} screenshot`} loading="lazy" decoding="async" />
                </div>
              </figure>
            )}
          </article>
        )
      })}
    </Section>
  )
}

export function Skills({ groups }) {
  if (!groups.length) return null
  return (
    <Section id="skills" title="Skills">
      <dl>
        {groups.map((g) => (
          <div className="skill-row" key={g.id}>
            <dt>{g.title}</dt>
            <dd>
              <ul>
                {g.items.map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ul>
            </dd>
          </div>
        ))}
      </dl>
    </Section>
  )
}

export function Achievements({ items }) {
  if (!items.length) return null
  return (
    <Section id="achievements" title="Achievements">
      <div>
        {items.map((a) => {
          const file = a.document ? publicUrl(a.document.file_path, { download: a.document.file_name }) : ''
          const link = file || safeHref(a.link_url)
          return (
            <article className="award" key={a.id}>
              <p className="entry-dates">{a.date_label}</p>
              <div>
                <h3>{a.title}</h3>
                {(a.issuer || a.description) && (
                  <p>{[a.issuer, a.description].filter(Boolean).join(' · ')}</p>
                )}
                {link && (
                  <a
                    href={link}
                    {...(file ? { download: true } : { target: '_blank', rel: 'noopener noreferrer' })}
                  >
                    {file ? 'Download certificate' : 'View credential'}
                  </a>
                )}
              </div>
            </article>
          )
        })}
      </div>
    </Section>
  )
}

export function Contact({ profile, resume }) {
  const links = (profile.links || []).filter((l) => safeHref(l.url))
  return (
    <section id="contact" className="section contact" aria-labelledby="contact-title">
      <div className="wrap" data-reveal>
        <h2 id="contact-title">{profile.contact_heading || 'Get in touch'}</h2>
        {profile.contact_body && <p className="contact-body">{profile.contact_body}</p>}
        {profile.email && (
          <a className="contact-mail" href={`mailto:${profile.email}`}>
            {profile.email}
          </a>
        )}
        <ul className="contact-list">
          {profile.show_phone && profile.phone && (
            <li>
              <a href={`tel:${profile.phone.replace(/[^+\d]/g, '')}`}>{profile.phone}</a>
            </li>
          )}
          {profile.location && <li>{profile.location}</li>}
          {links.map((l) => (
            <li key={l.url}>
              <a className="link-arrow" href={l.url} target="_blank" rel="noopener noreferrer">
                {l.label} <ArrowUpRight size={15} aria-hidden="true" />
              </a>
            </li>
          ))}
        </ul>
        <ResumeButton resume={resume} className="btn outline" />
      </div>
    </section>
  )
}
